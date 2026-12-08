@echo off
title M-Series — OpenWrt / Home NAS Media Server
if not exist "%~dp0movies" mkdir "%~dp0movies"
echo Starting M-Series Home NAS Server on http://localhost:8090/
echo Movies folder: %~dp0movies
start "" http://localhost:8090/
where py >nul 2>nul
if %errorlevel%==0 (
  py "%~dp0openwrt-nas\m_series_nas_server.py" --media-dir "%~dp0movies" --port 8090
) else (
  python "%~dp0openwrt-nas\m_series_nas_server.py" --media-dir "%~dp0movies" --port 8090
)
pause
