param([string]$BaseUrl='http://127.0.0.1:5188', [string]$ApiKey='')
$ErrorActionPreference='Stop'
$headers=@{}; if($ApiKey){$headers['X-Api-Key']=$ApiKey}
$view=Invoke-RestMethod "$BaseUrl/api/threads/fixture%3At3_demo/intelligence" -Headers $headers
if (!$view.run -or $view.status -eq 'Obsolete') { throw 'No current demo analysis to review.' }
$units=Invoke-RestMethod "$BaseUrl/api/analyses/$($view.run.id)/units" -Headers $headers
# Expected labels are specific to the synthetic demo. This is an evaluation, never a production classifier.
$cases=@(
    @{Id='fixture:t1_a';Stance='ReportsProblem';Minimum=1;Maximum=1;Description='Explicit waiting/booking problem'},
    @{Id='fixture:t1_b';Stance='Agrees';Minimum=1;Maximum=1;Description='Short agreement with parent context'},
    @{Id='fixture:t1_c';Stance='SuggestsSolution';Minimum=1;Maximum=1;Description='Paid workaround, not an unresolved first-person queue'},
    @{Id='fixture:t1_d';Stance='Asks';Minimum=0;Maximum=1;Description='Question must not become an assertion'},
    @{Id='fixture:t1_e';Stance='Contradicts';Minimum=1;Maximum=1;Description='Rare occurrence must preserve counterevidence'},
    @{Id='fixture:t1_f';Stance='';Minimum=0;Maximum=0;Description='Missing-context test instruction is not a domain pain'},
    @{Id='fixture:t3_demo';Stance='';Minimum=0;Maximum=0;Description='Synthetic fixture description is not a user pain'}
)
$checks=@(foreach($case in $cases){
    $cards=@($view.problems | Where-Object anchorId -eq $case.Id)
    $unit=@($units | Where-Object anchorId -eq $case.Id)
    $pass=$unit.Count -eq 1 -and $unit[0].state -eq 'Complete' -and
        $cards.Count -ge $case.Minimum -and $cards.Count -le $case.Maximum -and
        @($cards | Where-Object stance -ne $case.Stance).Count -eq 0
    [pscustomobject]@{Anchor=$case.Id;Passed=$pass;Cards=$cards.Count;Expected=$case.Stance;Actual=($cards.stance -join ',');UnitState=($unit.state -join ',');Check=$case.Description}
})
$checks | Format-Table -AutoSize
$allPassed=@($checks | Where-Object { !$_.Passed }).Count -eq 0 -and $view.run.rejected -eq 0 -and $view.status -eq 'Complete'
[pscustomobject]@{RunId=$view.run.id;Model=$view.run.model;Pipeline=$view.run.pipelineVersion;FixtureChecksPassed=$allPassed;
    PassedCases=@($checks | Where-Object Passed).Count;TotalCases=$checks.Count;HumanSemanticReview='StillRequired';AiRequestsSent=0} | ConvertTo-Json
if(!$allPassed){Write-Warning 'MVP 0 quality gate failed. Do not mark MVP 1 input quality accepted.'}
