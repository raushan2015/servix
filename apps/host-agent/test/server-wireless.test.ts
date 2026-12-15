// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { parseBluetoothDevices, parseBluetoothInfo, parseBluetoothShow } from '../src/settings/network/bluetooth/parse.js';
import { parseWifiList, wifiSecurity } from '../src/settings/network/wifi/parse.js';

describe('Wi-Fi scan', () => {
  const LIST = [
    ' :2E\\:80\\:88\\:F5\\:21\\:7A:Home:11:2462 MHz:100:WPA2',
    ' :2E\\:80\\:88\\:F5\\:21\\:7B:Home:36:5180 MHz:62:WPA2',
    ' :32\\:80\\:88\\:F5\\:21\\:7A::11:2462 MHz:90:WPA2',
    '*:5C\\:61\\:99\\:A9\\:E4\\:3B:Cafe\\: guests:1:2412 MHz:40:--',
    ' :AA\\:61\\:99\\:A9\\:E4\\:3B:Office:5:5975 MHz:55:WPA2 802.1X',
    '',
  ].join('\n');
  const nets = parseWifiList(LIST);
  it('keeps one entry per name — its strongest access point — and the network in use on top', () => {
    expect(nets.map((n) => [n.ssid, n.signal, n.inUse])).toEqual([
      ['Cafe: guests', 40, true],
      ['Home', 100, false],
      ['', 90, false],
      ['Office', 55, false],
    ]);
  });
  it('reads the access point, channel and band', () => {
    expect(nets[1]).toMatchObject({ bssid: '2E:80:88:F5:21:7A', channel: 11, band: '2.4 GHz' });
    expect(nets[3]).toMatchObject({ band: '6 GHz', security: 'WPA2 Enterprise', auth: 'enterprise' });
    expect(parseWifiList(' :AA\\:BB\\:CC\\:DD\\:EE\\:FF:Fast:36:5180 MHz:62:WPA3')[0]!.band).toBe('5 GHz');
  });
  it('says how a network is joined', () => {
    expect(wifiSecurity('--')).toEqual({ security: 'Open', auth: 'open' });
    expect(wifiSecurity('')).toEqual({ security: 'Open', auth: 'open' });
    expect(wifiSecurity('OWE')).toEqual({ security: 'Open (encrypted)', auth: 'open' });
    expect(wifiSecurity('WPA1 WPA2')).toEqual({ security: 'WPA WPA2', auth: 'password' });
    expect(wifiSecurity('WPA2 WPA3')).toEqual({ security: 'WPA2 WPA3', auth: 'password' });
    expect(wifiSecurity('WPA2 802.1X')).toEqual({ security: 'WPA2 Enterprise', auth: 'enterprise' });
  });
});

describe('bluetoothctl', () => {
  it('reads the adapter', () => {
    const show = 'Controller 90:DE:80:88:07:22 (public)\n\tManufacturer: 0x005d (93)\n\tName: ubuntu\n\tAlias: server-room\n\tPowered: yes\n\tPowerState: on\n\tDiscoverable: no\n\tDiscoverableTimeout: 0x000000b4 (180)\n\tPairable: yes\n\tDiscovering: yes\n';
    expect(parseBluetoothShow(show)).toEqual({ address: '90:DE:80:88:07:22', name: 'server-room', powered: true, discoverable: false, pairable: true, discovering: true });
    expect(parseBluetoothShow('No default controller available\n')).toBeNull();
  });
  it('lists device addresses, colour codes or not', () => {
    expect(parseBluetoothDevices('Device AA:BB:CC:DD:EE:FF WH-1000XM4\n\x1b[0;92mDevice 11:22:33:44:55:66 11-22-33-44-55-66\x1b[0m\n')).toEqual(['AA:BB:CC:DD:EE:FF', '11:22:33:44:55:66']);
  });
  it('reads a device, with the signal and battery in either notation', () => {
    const info = 'Device AA:BB:CC:DD:EE:FF (public)\n\tName: WH-1000XM4\n\tAlias: Desk headphones\n\tClass: 0x00240404 (2360324)\n\tIcon: audio-headset\n\tPaired: yes\n\tBonded: yes\n\tTrusted: no\n\tBlocked: no\n\tConnected: yes\n\tLegacyPairing: no\n\tRSSI: 0xffffffc4 (-60)\n\tBattery Percentage: 0x46 (70)\n';
    expect(parseBluetoothInfo(info)).toEqual({ address: 'AA:BB:CC:DD:EE:FF', name: 'Desk headphones', icon: 'audio-headset', paired: true, trusted: false, blocked: false, connected: true, rssi: -60, battery: 70 });
    expect(parseBluetoothInfo('Device 11:22:33:44:55:66 (random)\n\tAlias: 11-22-33-44-55-66\n\tPaired: no\n\tTrusted: no\n\tBlocked: no\n\tConnected: no\n\tRSSI: -82\n')).toEqual({ address: '11:22:33:44:55:66', name: '11-22-33-44-55-66', icon: null, paired: false, trusted: false, blocked: false, connected: false, rssi: -82, battery: null });
    expect(parseBluetoothInfo('Device AA:BB:CC:DD:EE:00 not available\n')).toBeNull();
  });
});
