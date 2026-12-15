// Web-Version: Der Buerotrakt ist nur in der Desktop-App offen (User 2026-12-15, Ladegroesse und Performance). Vor den
// Buero-Tueren im Gang haengt deshalb ein Absperrbrett «Under construction».
import * as THREE from 'three';

function boardTexture(label) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#f2c418';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#17181a';
  for (let x = -96; x < c.width + 96; x += 96) for (const y of [0, c.height - 56]) {
    g.beginPath();
    g.moveTo(x, y + 56); g.lineTo(x + 48, y + 56); g.lineTo(x + 96, y); g.lineTo(x + 48, y);
    g.fill();
  }
  g.textAlign = 'center';
  g.font = '700 92px system-ui, sans-serif';
  g.fillText('UNDER CONSTRUCTION', c.width / 2, 178, 960);
  g.font = '600 52px system-ui, sans-serif';
  g.fillText(`${label} · nur in der Desktop-App`, c.width / 2, 268, 960);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** doors: corridor.doors aus dem Raum-Manifest (box = [x0, x1, z0, z1]); wall: Wand des Gangs, an der die Tuer sitzt */
export function bauzaun(scene, doors) {
  const group = new THREE.Group();
  group.name = 'bauzaun';
  for (const d of doors) {
    const [x0, x1, z0, z1] = d.box;
    const long = d.wall === 'back';
    const w = (long ? x1 - x0 : z1 - z0) + 0.08;
    const edge = new THREE.MeshStandardMaterial({ color: 0xb8942a, roughness: 0.75 });
    const map = boardTexture(d.label);
    const face = new THREE.MeshStandardMaterial({ map, roughness: 0.7, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 }); // der Gang hat nur gebackenes Licht
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, w * 0.375, 0.018), [edge, edge, edge, edge, face, edge]); // +z = Vorderseite
    const y = 1.35;
    if (long) { m.position.set((x0 + x1) / 2, y, z0 - 0.012); m.rotation.y = Math.PI; }
    else if (d.wall === 'left') { m.position.set(x1 + 0.012, y, (z0 + z1) / 2); m.rotation.y = Math.PI / 2; }
    else { m.position.set(x0 - 0.012, y, (z0 + z1) / 2); m.rotation.y = -Math.PI / 2; }
    m.name = `bauzaun_${d.node}`;
    group.add(m);
  }
  scene.add(group);
  return group;
}
