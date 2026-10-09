"""Manual Actions delivery to an existing ECS service. No infrastructure creation or DB migrations.

AWS_ROLE_ARN uses GitHub OIDC; service/task roles must already exist from reviewed infrastructure.
Preserves existing service config, changes only image digest, checks rollout, and restores old task on failure.
"""
import json
import os
import subprocess
import tempfile
from pathlib import Path

def aws(*args):
    return json.loads(subprocess.check_output(['aws',*args,'--output','json'],text=True,encoding='utf-8'))

def deploy(cluster, service, image, container):
    current=aws('ecs','describe-services','--cluster',cluster,'--services',service)
    if current.get('failures') or len(current.get('services',[]))!=1:
        raise RuntimeError('ECS service not found; create infrastructure after reviewing the change set.')
    old=current['services'][0]['taskDefinition']
    task=aws('ecs','describe-task-definition','--task-definition',old)['taskDefinition']
    allowed={'family','taskRoleArn','executionRoleArn','networkMode','containerDefinitions','volumes','placementConstraints',
      'requiresCompatibilities','cpu','memory','pidMode','ipcMode','proxyConfiguration','inferenceAccelerators','ephemeralStorage','runtimePlatform'}
    task={k:v for k,v in task.items() if k in allowed}
    matches=[c for c in task['containerDefinitions'] if c['name']==container]
    if len(matches)!=1: raise RuntimeError('Expected exactly one named container in task definition.')
    matches[0]['image']=image
    with tempfile.TemporaryDirectory(prefix='brandtracker-release-') as temp:
        path=Path(temp)/'task.json';path.write_text(json.dumps(task),encoding='utf-8')
        new=aws('ecs','register-task-definition','--cli-input-json','file://'+path.as_posix())['taskDefinition']['taskDefinitionArn']
    aws('ecs','update-service','--cluster',cluster,'--service',service,'--task-definition',new)
    try:
        subprocess.run(['aws','ecs','wait','services-stable','--cluster',cluster,'--services',service],check=True)
        service_state=aws('ecs','describe-services','--cluster',cluster,'--services',service)['services'][0]
        if service_state['taskDefinition']!=new or service_state['runningCount']!=service_state['desiredCount']:
            raise RuntimeError('Deployment rolled back or did not reach desired count.')
    except Exception:
        aws('ecs','update-service','--cluster',cluster,'--service',service,'--task-definition',old)
        subprocess.run(['aws','ecs','wait','services-stable','--cluster',cluster,'--services',service],check=True)
        raise
    print(f'{container}: deployed {new}; previous={old}')

if __name__=='__main__':
    deploy(os.environ['ECS_CLUSTER'],os.environ['ECS_SERVICE'],os.environ['IMAGE_DIGEST'],os.environ['CONTAINER_NAME'])
