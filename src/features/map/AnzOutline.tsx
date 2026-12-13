import { useEffect, useRef } from 'react';
import outline from './anz-outline.json';

/** Small overview map using the same Natural Earth boundaries as Explore. */
export function AnzOutline() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = ref.current?.getContext('2d');
    if (!context) return;
    const scale = 13;
    const x = (longitude: number) => 55 + (longitude - 110) * scale;
    const y = (latitude: number) => 30 + (-8 - latitude) * scale;
    context.clearRect(0, 0, 1000, 580);
    context.strokeStyle = '#1c3346';
    context.lineWidth = 1;
    context.beginPath();
    for (let lon = 110; lon <= 180; lon += 10) {
      context.moveTo(x(lon), 0);
      context.lineTo(x(lon), 580);
    }
    for (let lat = -10; lat >= -50; lat -= 10) {
      context.moveTo(0, y(lat));
      context.lineTo(1000, y(lat));
    }
    context.stroke();
    for (const feature of outline) {
      context.fillStyle = feature.country === 'AUS' ? '#174353' : '#3d365f';
      context.strokeStyle = feature.country === 'AUS' ? '#89d4ee' : '#cab5f4';
      context.lineWidth = 2;
      for (const ring of feature.rings) {
        context.beginPath();
        ring.forEach(([lon, lat], index) => index ? context.lineTo(x(lon), y(lat)) : context.moveTo(x(lon), y(lat)));
        context.closePath();
        context.fill();
        context.stroke();
      }
    }
    context.fillStyle = '#b0d8e5';
    context.font = '600 25px system-ui';
    context.fillText('AU', x(132), y(-26));
    context.fillText('NZ', x(176), y(-45));
  }, []);
  return <canvas ref={ref} width={1000} height={580} aria-hidden="true" />;
}
