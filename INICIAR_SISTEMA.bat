@echo off
setlocal
title Sistema de Gestao de Especialidades - Full Stack
cd /d "%~dp0"

echo ===============================================================================
echo   SISTEMA DE GESTAO DE ESPECIALIDADES E MESTRADOS - CLUBE DE DESBRAVADORES
echo   Versao 3.0.0 - Full Stack (Node.js REST API + Banco Relacional SQLite)
echo   Desenvolvido para: Milton (ADS 5o Semestre)
echo ===============================================================================
echo.

set "NODE_EXE="
where node >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    set "NODE_EXE=node"
) else if exist "%ProgramFiles%\nodejs\node.exe" (
    set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
)

if not defined NODE_EXE goto :erro_node_ausente

set "NODE_VER="
for /f "delims=" %%V in ('"%NODE_EXE%" -v 2^>nul') do set "NODE_VER=%%V"

call "%NODE_EXE%" -e "process.exit(parseInt(process.versions.node.split('.')[0], 10) >= 22 ? 0 : 1)" >nul 2>&1
if %ERRORLEVEL% NEQ 0 goto :erro_node_versao

echo Iniciando o servidor e abrindo o navegador...
echo.

call "%NODE_EXE%" servidor.js --open
set "SERVER_EXIT=%ERRORLEVEL%"

if %SERVER_EXIT% NEQ 0 goto :erro_servidor
exit /b 0

:erro_node_ausente
echo.
echo ===============================================================================
echo [ERRO] Node.js nao foi encontrado no sistema.
echo Instale o Node.js v22 ou superior (https://nodejs.org) e tente novamente.
echo ===============================================================================
echo.
pause
exit /b 1

:erro_node_versao
echo.
echo ===============================================================================
echo [ERRO] Versao do Node.js incompativel (%NODE_VER%).
echo Este sistema requer Node.js v22 ou superior (modulo nativo node:sqlite).
echo Atualize em: https://nodejs.org
echo ===============================================================================
echo.
pause
exit /b 1

:erro_servidor
echo.
echo ===============================================================================
echo [ERRO] O servidor nao pode ser iniciado ou encerrou com erro (codigo %SERVER_EXIT%).
echo Verifique se a porta 8080 esta livre ou consulte as mensagens acima.
echo ===============================================================================
echo.
pause
exit /b %SERVER_EXIT%
