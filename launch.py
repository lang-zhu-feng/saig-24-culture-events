"""Windows launcher for #24. Probes only the local landing page before startup."""
import http.client
import ipaddress
import json
import os
from pathlib import Path
import subprocess
import sys
import webbrowser

HERE = Path(__file__).resolve().parent
PORT = int(os.getenv('APP_PORT', '8624'))
BASE = f'http://127.0.0.1:{PORT}/'

def reuse():
    conn = http.client.HTTPConnection('127.0.0.1', PORT, timeout=3)
    try:
        conn.request('GET', '/')
        response = conn.getresponse()
        page = response.read(131072).decode('utf8', 'replace')
    except ConnectionRefusedError:
        return False
    finally:
        conn.close()
    if response.status != 200 or '巷里 · 文化活动' not in page or 'id="editor"' not in page:
        raise RuntimeError(f'{PORT} 端口已被其他程序占用。请检查后重新启动。')
    print('复用正在运行的主办页。保持原启动模式、场次和二维码。', BASE)
    if not os.getenv('APP_HEADLESS'):webbrowser.open(BASE)
    return True

def private_iface(cidr):
    interface = ipaddress.ip_interface(cidr)
    if interface.version == 4 and any(interface.network.subnet_of(ipaddress.ip_network(x)) for x in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')):
        return str(interface)
    raise ValueError('请指定带前缀长度的私有 IPv4 地址。')

def network():
    manual = os.getenv('APP_LAN')
    if manual:
        if '/' not in manual:
            raise ValueError('APP_LAN 需提供本机地址和前缀长度。')
        return private_iface(manual)
    query = r"""
    $ErrorActionPreference='Stop'
    $physical = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up' | Select-Object -ExpandProperty ifIndex)
    $addresses = @(Get-NetIPConfiguration | Where-Object { $_.InterfaceIndex -in $physical -and $_.IPv4DefaultGateway } |
      ForEach-Object { $_.IPv4Address } | Where-Object { $_.AddressState -eq 'Preferred' } |
      ForEach-Object { "$($_.IPAddress)/$($_.PrefixLength)" })
    ConvertTo-Json -InputObject $addresses -Compress
    """
    powershell = Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    raw = subprocess.check_output([str(powershell),'-NoProfile','-NonInteractive','-Command',query], timeout=25)
    candidates = set()
    for cidr in json.loads(raw):
        try:
            candidates.add(private_iface(cidr))
        except ValueError:
            pass
    if len(candidates) != 1:
        raise RuntimeError('无法唯一确定网络。请连接一个受信任的热点，或按 README 设置 APP_LAN。候选地址 '+', '.join(sorted(candidates)))
    return candidates.pop()

def main():
    if reuse():
        return 0
    args = ['--lan', network()] if '--lan' in sys.argv else []
    if not os.getenv('APP_HEADLESS'):args.append('--open')
    try:
        return subprocess.call([sys.executable, '-B', 'app.py', *args], cwd=HERE)
    except KeyboardInterrupt:
        return 0

if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as exc:
        print('无法启动文化活动助手。', exc)
        sys.exit(1)
