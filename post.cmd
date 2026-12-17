@echo off
pushd "%~dp0"
node --use-system-ca --env-file-if-exists=.env buffer.mjs %*
set "result=%errorlevel%"
popd
exit /b %result%
