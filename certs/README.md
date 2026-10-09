# Amazon RDS trust bundle

`global-bundle.pem` downloaded 2026-10-09 from the official AWS trust store:
https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem

SHA256 at download: `fe45bbebf92ad3e27a583bbb2ddd1553c521ed4d49af5514dc0a40372ea5395c`.
Public CA certificates, not private keys or credentials. The AWS connection secret uses
`SSL Mode=VerifyFull;Root Certificate=/app/certs/global-bundle.pem`.
Refresh and verify the bundle during RDS CA rotation and before each production release.
