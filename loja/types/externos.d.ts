declare module 'geoip-lite' {
  const geoip: { lookup(ip: string): { country: string; region: string; city: string } | null };
  export default geoip;
}
declare module '@svg-maps/brazil' {
  const map: { label: string; viewBox: string; locations: { id: string; name: string; path: string }[] };
  export default map;
}
