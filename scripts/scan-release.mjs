// Run only on a trusted Windows review machine. No files are sent to the website.
import { generateKeyPair, exportPKCS8, exportSPKI, importPKCS8, SignJWT } from 'jose';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, realpath } from 'node:fs/promises';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const [mode, key, file] = process.argv.slice(2);
if (!key || !['--init','--source-reviewed'].includes(mode))
  throw Error('用法：node scripts/scan-release.mjs --init <私钥路径> 或 --source-reviewed <私钥路径> <已审核来源的文件>');
const root = await realpath(fileURLToPath(new URL('..',import.meta.url)));
const keyPath = resolve(key);
const folder = relative(root, await realpath(dirname(keyPath)));
if (!isAbsolute(folder) && !/^\.\.([/\\]|$)/.test(folder)) throw Error('请将密钥保存在仓库外的受限目录。');
if (mode === '--init') {
  const pair = await generateKeyPair('ES256',{extractable:true});
  await writeFile(keyPath,await exportPKCS8(pair.privateKey),{flag:'wx',mode:0o600});
  await writeFile(keyPath+'.pub',await exportSPKI(pair.publicKey),{flag:'wx'});
  console.log('已创建本机签名密钥。仅将 .pub 公钥配置到后台。');
} else {
  if (process.platform!=='win32'||!file) throw Error('请在启用 Microsoft Defender 的 Windows 审核机上指定发行文件。');
  // The read handle denies concurrent replacement or modification during scanning and hashing.
  const script = `
    $ErrorActionPreference='Stop'
    $status=Get-MpComputerStatus
    if (!$status.AntivirusEnabled -or !$status.AMServiceEnabled -or $status.AntivirusSignatureAge -gt 1) { throw 'Defender unavailable or definitions out of date' }
    $scanner=Join-Path $env:ProgramFiles 'Windows Defender\\MpCmdRun.exe'
    $stream=[System.IO.File]::Open($env:FIMEL_REVIEW_FILE,'Open','Read','Read')
    try {
      if ($stream.Length -lt 1 -or $stream.Length -gt 1GB) { throw 'Invalid file size' }
      $output=& $scanner -Scan -ScanType 3 -File $env:FIMEL_REVIEW_FILE -DisableRemediation
      if ($LASTEXITCODE -ne 0) { throw 'Scan failed or file flagged' }
      $digest=Get-FileHash -InputStream $stream -Algorithm SHA256
      @{sha256=$digest.Hash.ToLowerInvariant();size=$stream.Length} | ConvertTo-Json -Compress
    } finally { $stream.Dispose() }
  `;
  const path = await realpath(file);
  const payload = JSON.parse(execFileSync(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command',script], {encoding:'utf8',windowsHide:true,env:{...process.env,FIMEL_REVIEW_FILE:path}}));
  const token = await new SignJWT({...payload,result:'clean',sourceReviewed:true})
    .setProtectedHeader({alg:'ES256'}).setIssuer('fimel-scanner').setAudience('fimel-release')
    .setIssuedAt().setExpirationTime('7d').sign(await importPKCS8(await readFile(keyPath,'utf8'),'ES256'));
  await writeFile(path+'.jwt', token, {flag:'wx'});
  console.log('审核凭证已保存为同名 .jwt 文件，SHA-256',payload.sha256);
}
