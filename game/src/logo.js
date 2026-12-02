// Original-Logo von leyoNET (vendor/leyonet/branding/leyoNET.svg, Marke leyoNET) - unveraendert eingebunden,
// nur fuer die Darstellung skaliert. Intro-Animation per CSS (style.css .ly-logo.intro): Knoten erscheinen,
// Linien zeichnen sich, «e o» blenden ein, «NET» wird getippt, dann «DC».
import raw from '../../vendor/leyonet/branding/leyoNET.svg?raw';
import url from '../../vendor/leyonet/branding/leyoNET.svg?url';
import './logo.css';

export const LOGO_URL = url;

/** SVG-Text fuer innerHTML: feste Breite/Hoehe und die title-ID raus (mehrere Logos auf einer Seite) */
export function logoSvg() {
  return raw.replace(/<\?xml[^>]*>/, '')
    .replace(/\s(width|height)="\d+"/g, '')
    .replace(/\saria-labelledby="[^"]*"/, ' aria-label="leyoNET"')
    .replace(/<title[^>]*>[\s\S]*?<\/title>/, '');
}

/** Logo-Element: { intro: Animation abspielen, sub: Zusatz rechts (z.B. 'DC'), size: 'l'|'m'|'s' } */
export function logoEl({ intro = false, sub = 'DC', size = 'm' } = {}) {
  const d = document.createElement('div');
  d.className = `ly-logo ly-${size}${intro ? ' intro' : ''}`;
  d.innerHTML = `${logoSvg()}${sub ? `<span class="ly-sub">${sub}</span>` : ''}`;
  return d;
}
