/* Open stations that really returned data, not merely listed.
   Checked on 2026-12-23 against service.earthscope.org (FDSN dataselect, channel BHZ) with a
   60 s window from the day before and one ending a few minutes earlier. 27 stations were tried.
   No open data then: every GE (GEOFON) station tried in Indonesia, PS JAY/KSI/PSI, MY KKM/LDM,
   MS BTDF, TM SKLT and AU XMIS. MY KSM answered for the older window only.
   Coordinates and site names come from the FDSN station service. */

export interface OpenStation { net: string, sta: string, loc: string, lat: number, lon: number, place: string, code: string }

const station = (net: string, sta: string, loc: string, lat: number, lon: number, place: string): OpenStation => ({ net, sta, loc, lat, lon, place, code: `${net}.${sta}` })

export const STATIONS = [
  station('II', 'KAPI', '00', -5.0142, 119.7517, 'Kappang, South Sulawesi'),
  station('AU', 'XMI', '00', -10.4501, 105.6884, 'Christmas Island'),
  station('II', 'COCO', '00', -12.1901, 96.8349, 'Cocos (Keeling) Islands'),
  station('AU', 'KNRA', '00', -15.6769, 128.7628, 'Kununurra, Australia'),
  station('AU', 'MTN', '00', -12.8436, 131.1327, 'Manton Dam, near Darwin'),
  station('IU', 'DAV', '00', 7.0697, 125.5791, 'Davao, Philippines'),
  station('MY', 'IPM', '--', 4.4795, 101.0255, 'Ipoh, Malaysia'),
  station('MY', 'KUM', '--', 5.2902, 100.6492, 'Kulim, Malaysia'),
  station('MY', 'KOM', '--', 1.7922, 103.8467, 'Kota Tinggi, Malaysia'),
  station('MY', 'KSM', '--', 1.4733, 110.3083, 'Kuching, Borneo'),
  station('MY', 'SBM', '--', 2.4529, 112.2140, 'Sibu, Borneo'),
  station('MS', 'UBIN', '--', 1.4179, 103.9538, 'Pulau Ubin, Singapore'),
  station('PS', 'KOR', '--', 7.3436, 134.4741, 'Koror, Palau'),
]

/* Who runs each network, and its DOI where fdsn.org/networks/detail/<code>/ lists one (2026-12-23). */
export const NETWORKS: Record<string, { name: string, by: string, doi?: string }> = {
  AU: { name: 'Australian National Seismograph Network', by: 'Geoscience Australia', doi: '10.26186/144675' },
  II: { name: 'Global Seismograph Network (II)', by: 'EarthScope Consortium', doi: '10.7914/SN/II' },
  IU: { name: 'Global Seismograph Network (IU)', by: 'USGS Albuquerque Seismological Laboratory', doi: '10.7914/SN/IU' },
  MY: { name: 'Malaysian National Seismic Network', by: 'Malaysian Meteorological Service' },
  MS: { name: 'Singapore Seismological Network', by: 'Meteorological Service Singapore' },
  PS: { name: 'Pacific21', by: 'Earthquake Research Institute, University of Tokyo' },
}
