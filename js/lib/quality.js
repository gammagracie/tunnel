// Phones and tablets get a lighter build of the same ride: fewer pixels, half
// the vertices in big landscapes, smaller photos. Force it with ?lite=1 or ?lite=0.
const forced = new URLSearchParams(location.search).get('lite');
export const LITE = forced !== null ? forced !== '0'
  : matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
export const pick = (full, lite) => (LITE ? lite : full);
