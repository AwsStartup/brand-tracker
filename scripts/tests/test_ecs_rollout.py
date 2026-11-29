import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ecs_rollout import rollout


class Ecs:
    def __init__(self):
        self.current = {"web": "web:7", "worker": "worker:3"}
        self.registered = {}
        self.updates = []
        self.exit_code = 0
        self.reject_launch = False
        self.lose_worker_ack = False
        self.unexpected_stable = False
        self.migration = None

    def __call__(self, operation, *args):
        def value(flag):
            return args[args.index(flag) + 1]

        if operation == "describe-services":
            component = value("--services").rsplit("-", 1)[1]
            revision = self.current[component]
            return {"services": [{"taskDefinition": revision, "desiredCount": 1, "runningCount": 1,
                                  "deployments": [{"status": "PRIMARY", "taskDefinition": revision}],
                                  "networkConfiguration": {"awsvpcConfiguration": {"subnets": ["subnet-test"]}}}]}
        if operation == "describe-task-definition":
            arn = value("--task-definition")
            component = arn.split(":")[0]
            return {"taskDefinition": {"taskDefinitionArn": arn, "revision": 3, "status": "ACTIVE",
                                       "family": component, "taskRoleArn": "task-role",
                                       "containerDefinitions": [{"name": component, "image": "old"},
                                                                {"name": "sidecar", "image": "keep"}]},
                    "tags": [{"key": "aws:system", "value": "skip"}, {"key": "owner", "value": "keep"}]}
        if operation == "register-task-definition":
            definition = json.loads(value("--cli-input-json"))
            component = definition["family"]
            self.registered[component] = definition
            return {"taskDefinition": {"taskDefinitionArn": component + ":8"}}
        if operation == "run-task":
            self.migration = (value("--task-definition"), json.loads(value("--overrides")), json.loads(value("--network-configuration")))
            if self.reject_launch:
                return {"failures": [{"reason": "capacity"}], "tasks": []}
            return {"tasks": [{"taskArn": "task:1"}]}
        if operation == "describe-tasks":
            return {"tasks": [{"taskDefinitionArn": "web:8", "containers": [
                {"name": "sidecar", "exitCode": 0}, {"name": "web", "exitCode": self.exit_code}]}]}
        if operation == "update-service":
            component = value("--service").rsplit("-", 1)[1]
            self.current[component] = value("--task-definition")
            self.updates.append(self.current[component])
            if component == "worker" and self.lose_worker_ack:
                self.lose_worker_ack = False
                raise RuntimeError("ack lost")
        elif operation == "wait":
            if self.unexpected_stable and args[0] == "services-stable" and self.current["web"] == "web:8":
                self.current["web"] = "web:7"
        else:
            raise AssertionError(operation)
        return {}


class RolloutTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.receipt = Path(tmp.name) / "release.json"
        self.ecs = Ecs()
        self.images = {c: f"registry.test/brandtracker-{c}@sha256:" + "a" * 64 for c in ("web", "worker")}

    def deploy(self):
        rollout("staging", self.images, self.receipt, self.ecs)

    def test_migrate_and_serve_exact_revisions(self):
        self.deploy()
        for component, definition in self.ecs.registered.items():
            self.assertEqual(self.images[component], definition["containerDefinitions"][0]["image"])
            self.assertEqual("keep", definition["containerDefinitions"][1]["image"])
            self.assertEqual("task-role", definition["taskRoleArn"])
            self.assertNotIn("revision", definition)
            self.assertEqual([{"key": "owner", "value": "keep"}], definition["tags"])
        self.assertEqual(("web:8", {"containerOverrides": [{"name": "web", "command": ["--migrate"]}]},
                          {"awsvpcConfiguration": {"subnets": ["subnet-test"]}}), self.ecs.migration)
        self.assertEqual(["web:8", "worker:8"], self.ecs.updates)
        self.assertEqual("verified", json.loads(self.receipt.read_text())["status"])

    def test_migration_exit_fails_closed_even_with_a_successful_sidecar(self):
        self.ecs.exit_code = 2
        with self.assertRaises(RuntimeError): self.deploy()
        self.assertEqual([], self.ecs.updates)

    def test_launch_failure_cannot_update_services(self):
        self.ecs.reject_launch = True
        with self.assertRaises(RuntimeError): self.deploy()
        self.assertEqual([], self.ecs.updates)

    def test_rollback_after_lost_worker_ack(self):
        self.ecs.lose_worker_ack = True
        with self.assertRaises(RuntimeError): self.deploy()
        self.assertEqual(["web:8", "worker:8", "worker:3", "web:7"], self.ecs.updates)
        self.assertEqual("previous services restored", json.loads(self.receipt.read_text())["status"])

    def test_waiter_cannot_approve_the_wrong_revision(self):
        self.ecs.unexpected_stable = True
        with self.assertRaises(RuntimeError): self.deploy()
        self.assertEqual({"web": "web:7", "worker": "worker:3"}, self.ecs.current)

    def test_mutable_tag_is_rejected_before_aws(self):
        self.images["web"] = "registry.test/brandtracker-web:latest"
        with self.assertRaises(ValueError): self.deploy()
        self.assertEqual({}, self.ecs.registered)

    def test_stopped_service_rejects_rollout_before_any_changes(self):
        for stopped in ("web", "worker"):
            with self.subTest(service=stopped):
                def call(operation, *args):
                    result = self.ecs(operation, *args)
                    if operation == "describe-services" and f"brandtracker-staging-{stopped}" in args:
                        result["services"][0].update(desiredCount=0, runningCount=0)
                    return result

                with self.assertRaisesRegex(RuntimeError, "insufficient running tasks"):
                    rollout("staging", self.images, self.receipt, call)
                self.assertEqual({}, self.ecs.registered)
                self.assertIsNone(self.ecs.migration)
                self.assertEqual([], self.ecs.updates)

    def test_worker_updates_sentiment_sidecar_when_sentiment_digest_is_provided(self):
        self.images["sentiment"] = "registry.test/brandtracker-sentiment@sha256:" + "b" * 64

        def call(operation, *args):
            result = self.ecs(operation, *args)
            if operation == "describe-task-definition" and "worker:3" in args:
                result["taskDefinition"]["containerDefinitions"].append({"name": "sentiment", "image": "old-sentiment"})
            return result

        rollout("staging", self.images, self.receipt, call)
        worker_containers = {c["name"]: c["image"] for c in self.ecs.registered["worker"]["containerDefinitions"]}
        self.assertEqual(self.images["worker"], worker_containers["worker"])
        self.assertEqual(self.images["sentiment"], worker_containers["sentiment"])
        self.assertEqual("keep", worker_containers["sidecar"])
        self.assertEqual(["web:8", "worker:8"], self.ecs.updates)

    def test_mutable_sentiment_tag_is_rejected_before_aws(self):
        self.images["sentiment"] = "registry.test/brandtracker-sentiment:latest"
        with self.assertRaises(ValueError):
            self.deploy()
        self.assertEqual({}, self.ecs.registered)

    def test_missing_sentiment_container_in_worker_task_fails_closed(self):
        self.images["sentiment"] = "registry.test/brandtracker-sentiment@sha256:" + "b" * 64
        with self.assertRaisesRegex(RuntimeError, "Expected one sentiment container"):
            self.deploy()
        self.assertEqual([], self.ecs.updates)

    def test_aws_only_tags_omit_tags_field_before_register_task_definition(self):
        def call(operation, *args):
            result = self.ecs(operation, *args)
            if operation == "describe-task-definition":
                result["tags"] = [{"key": "aws:cloudformation:stack-name", "value": "brandtracker-staging"}]
            return result

        rollout("staging", self.images, self.receipt, call)
        for definition in self.ecs.registered.values():
            self.assertNotIn("tags", definition)
