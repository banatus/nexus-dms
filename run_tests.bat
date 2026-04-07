@echo off
echo ================================================
echo   NexusDMS — Unit Test Runner
echo ================================================

REM Step 1: Install test dependencies
echo [1/3] Installing test dependencies...
pip install -q -r tests/requirements-test.txt

REM Step 2: Run all backend tests with verbose output
echo [2/3] Running backend tests...
cd /d %~dp0
set PYTHONPATH=%~dp0backend
pytest tests/backend/ -v --tb=short --no-header -rN

REM Step 3: Show result summary
echo.
echo [3/3] Done! Check output above for PASS / FAIL results.
pause
