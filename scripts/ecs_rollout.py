"""Migrate and roll out a pair of immutable BrandTracker images on an existing ECS stack."""
import argparse
import json
from pathlib import Path
import re
import subprocess


def aws(*args):
    result = subprocess.run(["aws", "ecs", *args, "--output", "json"], check=True,
                            text=True, stdout=subprocess.PIPE)
    return json.loads(result.stdout) if result.stdout.strip() else {}


def describe_service(call, cluster, name):
    response = call("describe-services", "--cluster", cluster, "--services", name)
    if response.get("failures") or len(response["services"]) != 1:
        raise RuntimeError(f"Could not resolve service {name}")
    return response["services"][0]


def register(call, previous, container_images):
    response = call("describe-task-definition", "--task-definition", previous, "--include", "TAGS")
    definition = response["taskDefinition"]
    for key in ("taskDefinitionArn", "revision", "status", "requiresAttributes", "compatibilities",
                "registeredAt", "registeredBy", "deregisteredAt"):
        definition.pop(key, None)
    for component, image in container_images.items():
        containers = [c for c in definition["containerDefinitions"] if c["name"] == component]
        if len(containers) != 1:
            raise RuntimeError(f"Expected one {component} container in {previous}")
        containers[0]["image"] = image
    tags = [t for t in response.get("tags", []) if not t["key"].lower().startswith("aws:")]
    if tags:
        definition["tags"] = tags
    else:
        definition.pop("tags", None)
    return call("register-task-definition", "--cli-input-json", json.dumps(definition))["taskDefinition"]["taskDefinitionArn"]


def verify(call, cluster, services, revisions):
    call("wait", "services-stable", "--cluster", cluster, "--services", *services.values())
    for component, name in services.items():
        state = describe_service(call, cluster, name)
        primary = [d["taskDefinition"] for d in state["deployments"] if d["status"] == "PRIMARY"]
        if primary != [revisions[component]] or state["taskDefinition"] != revisions[component]:
            raise RuntimeError(f"{name} stabilized on an unexpected revision")
        if state["desiredCount"] < 1 or state["runningCount"] != state["desiredCount"]:
            raise RuntimeError(f"{name} has insufficient running tasks")


def rollout(environment, images, receipt_path, call=aws):
    valid_sets = ({"web", "worker"}, {"web", "worker", "sentiment"})
    if environment not in ("staging", "prod") or set(images) not in valid_sets:
        raise ValueError("Web, worker (and optional sentiment sidecar) images and a supported environment are required")
    for component, image in images.items():
        if not re.fullmatch(r"[^/@\s]+/brandtracker-" + component + r"@sha256:[0-9a-f]{64}", image):
            raise ValueError(f"Expected a digest for the {component} repository")
    cluster = "brandtracker-" + environment
    service_components = ("web", "worker")
    services = {c: f"{cluster}-{c}" for c in service_components}
    states = {c: describe_service(call, cluster, name) for c, name in services.items()}
    previous = {c: state["taskDefinition"] for c, state in states.items()}
    verify(call, cluster, services, previous)
    worker_containers = {"worker": images["worker"]}
    if "sentiment" in images:
        worker_containers["sentiment"] = images["sentiment"]
    task_containers = {"web": {"web": images["web"]}, "worker": worker_containers}
    revisions = {c: register(call, previous[c], task_containers[c]) for c in service_components}
    receipt = {"cluster": cluster, "previous": previous, "release": revisions, "images": images}

    def record(status):
        receipt["status"] = status
        receipt_path.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")

    record("awaiting migration")
    web = states["web"]
    migration = call("run-task", "--cluster", cluster, "--launch-type", "FARGATE",
                     "--platform-version", web.get("platformVersion") or "LATEST",
                     "--task-definition", revisions["web"],
                     "--network-configuration", json.dumps(web["networkConfiguration"]),
                     "--overrides", json.dumps({"containerOverrides": [{"name": "web", "command": ["--migrate"]}]}))
    if migration.get("failures") or len(migration.get("tasks", [])) != 1:
        raise RuntimeError("ECS did not start the migration task")
    task = migration["tasks"][0]["taskArn"]
    receipt["migrationTask"] = task
    record("migration running")
    call("wait", "tasks-stopped", "--cluster", cluster, "--tasks", task)
    result = call("describe-tasks", "--cluster", cluster, "--tasks", task)
    if result.get("failures") or len(result.get("tasks", [])) != 1:
        raise RuntimeError("Missing migration task result")
    stopped = result["tasks"][0]
    codes = [c.get("exitCode") for c in stopped["containers"] if c["name"] == "web"]
    if stopped["taskDefinitionArn"] != revisions["web"] or codes != [0]:
        record("migration failed")
        raise RuntimeError("The release migration did not exit successfully")

    attempted = []
    try:
        record("updating services")
        for component, name in services.items():
            if describe_service(call, cluster, name)["taskDefinition"] != previous[component]:
                raise RuntimeError(f"{name} changed during migration")
            attempted.append(component)
            call("update-service", "--cluster", cluster, "--service", name, "--task-definition", revisions[component])
        verify(call, cluster, services, revisions)
    except Exception:
        # Re-read after a lost acknowledgement. An independent deployment keeps its own revision.
        record("checking rollback")
        for component in reversed(attempted):
            name = services[component]
            if describe_service(call, cluster, name)["taskDefinition"] == revisions[component]:
                call("update-service", "--cluster", cluster, "--service", name, "--task-definition", previous[component])
        verify(call, cluster, services, previous)
        record("previous services restored")
        raise
    record("verified")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("environment", choices=["staging", "prod"])
    parser.add_argument("web_image")
    parser.add_argument("worker_image")
    parser.add_argument("sentiment_image", nargs="?")
    args = parser.parse_args()
    release_images = {"web": args.web_image, "worker": args.worker_image}
    if args.sentiment_image:
        release_images["sentiment"] = args.sentiment_image
    rollout(args.environment, release_images, Path("ecs-release.json"))
