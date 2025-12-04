# 杀死占用指定端口的进程
# 使用方法: .\kill-port.ps1 [端口号]
# 示例: .\kill-port.ps1 3000

param(
    [int]$Port = 3000
)

Write-Host "🔍 查找占用端口 $Port 的进程..." -ForegroundColor Yellow

try {
    $connection = Get-NetTCPConnection -LocalPort $Port -ErrorAction Stop
    $processId = $connection.OwningProcess
    $process = Get-Process -Id $processId

    Write-Host "📋 找到进程:" -ForegroundColor Cyan
    Write-Host "  PID:  $processId" -ForegroundColor Gray
    Write-Host "  名称: $($process.Name)" -ForegroundColor Gray
    Write-Host "  路径: $($process.Path)" -ForegroundColor Gray
    Write-Host ""

    $confirm = Read-Host "是否杀死此进程? (Y/N)"

    if ($confirm -eq 'Y' -or $confirm -eq 'y') {
        Stop-Process -Id $processId -Force
        Write-Host "✅ 进程已终止" -ForegroundColor Green
        Write-Host "现在可以运行: npm run dev" -ForegroundColor Gray
    } else {
        Write-Host "❌ 已取消" -ForegroundColor Yellow
    }
} catch {
    Write-Host "✅ 端口 $Port 未被占用" -ForegroundColor Green
    Write-Host "可以直接运行: npm run dev" -ForegroundColor Gray
}
