import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const dataDir = resolve(projectRoot, "public/data");
const templateDir = resolve(projectRoot, "templates");
mkdirSync(dataDir, { recursive: true });
mkdirSync(templateDir, { recursive: true });

const coastalSites = [
  ["Aceh", "Kab. Simeulue", "Simeulue", 2.53, 96.11], ["Sumatera Utara", "Kab. Nias Selatan", "Nias Selatan", -0.62, 97.76],
  ["Sumatera Barat", "Kab. Kep. Mentawai", "Mentawai", -2.08, 99.61], ["Kepulauan Riau", "Kab. Natuna", "Natuna", 3.91, 108.22],
  ["Kepulauan Riau", "Kab. Bintan", "Bintan", 1.04, 104.61], ["Kep. Bangka Belitung", "Kab. Belitung", "Belitung", -2.87, 107.72],
  ["Lampung", "Kab. Pesawaran", "Pahawang", -5.68, 105.23], ["DKI Jakarta", "Kab. Kepulauan Seribu", "Kepulauan Seribu", -5.62, 106.58],
  ["Jawa Tengah", "Kab. Jepara", "Karimunjawa", -5.84, 110.45], ["Jawa Timur", "Kab. Banyuwangi", "Banyuwangi", -8.18, 114.38],
  ["Bali", "Kab. Buleleng", "Pemuteran", -8.14, 114.66], ["Nusa Tenggara Barat", "Kab. Lombok Utara", "Gili Matra", -8.35, 116.05],
  ["Nusa Tenggara Barat", "Kab. Sumbawa", "Moyo", -8.28, 117.55], ["Nusa Tenggara Timur", "Kab. Manggarai Barat", "Komodo", -8.55, 119.52],
  ["Nusa Tenggara Timur", "Kab. Sikka", "Maumere", -8.59, 122.24], ["Nusa Tenggara Timur", "Kab. Alor", "Alor", -8.25, 124.66],
  ["Kalimantan Timur", "Kab. Berau", "Derawan", 2.24, 118.38], ["Sulawesi Utara", "Kota Manado", "Bunaken", 1.62, 124.76],
  ["Sulawesi Tengah", "Kab. Tojo Una-Una", "Togean", -0.42, 121.88], ["Sulawesi Tenggara", "Kab. Wakatobi", "Wakatobi", -5.54, 123.76],
  ["Sulawesi Selatan", "Kab. Kep. Selayar", "Selayar", -6.21, 120.46], ["Maluku", "Kab. Maluku Tengah", "Banda", -4.52, 129.90],
  ["Maluku", "Kab. Maluku Tenggara", "Kepulauan Kei", -5.64, 132.73], ["Maluku Utara", "Kab. Halmahera Selatan", "Bacan", -0.65, 127.49],
  ["Maluku Utara", "Kab. Pulau Morotai", "Morotai", 2.31, 128.48], ["Papua Barat Daya", "Kab. Raja Ampat", "Raja Ampat", -0.56, 130.52],
  ["Papua", "Kab. Biak Numfor", "Biak", -1.16, 136.25], ["Papua Barat", "Kab. Teluk Wondama", "Teluk Cenderawasih", -2.62, 134.56],
  ["Papua Barat", "Kab. Fakfak", "Fakfak", -2.92, 132.29], ["Maluku", "Kab. Kepulauan Aru", "Kepulauan Aru", -6.17, 134.53],
];
const causes = ["Sedimentasi", "Bleaching", "Penangkapan destruktif", "Limbah pesisir", "Aktivitas wisata", "Badai dan gelombang"];
const methods = ["Transplantasi", "Coral nursery", "Reef star", "Modul beton", "Biorock"];
const protocols = ["Photo quadrat", "Belt transect", "Point intercept", "Fish belt survey"];

function seeded(seed) { const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return value - Math.floor(value); }
function pointNear(index, lat, lng, radius) {
  const angle = seeded(index * 2.71) * Math.PI * 2;
  const distance = (0.14 + seeded(index * 7.43) * 0.86) * radius;
  return [lat + Math.sin(angle) * distance, lng + Math.cos(angle) * distance * 1.15];
}
function csvCell(value) { return `"${String(value).replaceAll('"', '""')}"`; }
function writeCsv(filename, headers, rows) {
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
  writeFileSync(resolve(dataDir, filename), csv);
  writeFileSync(resolve(templateDir, filename.replace(".csv", "-template.csv")), [headers, rows[0]].map((row) => row.map(csvCell).join(",")).join("\n") + "\n");
}

const damageHeaders = ["id", "name", "province", "regency", "year", "latitude", "longitude", "severity", "score", "coralLoss", "hardCoral", "deadCoral", "bleaching", "rubble", "macroAlgae", "cause", "source"];
const damageRows = Array.from({ length: 96 }, (_, index) => {
  const site = coastalSites[(index * 11 + 3) % coastalSites.length];
  const [lat, lng] = pointNear(index + 1, site[3], site[4], 0.52);
  const score = 28 + Math.round(seeded(index * 5.17) * 72);
  const severity = score >= 82 ? "Kritis" : score >= 64 ? "Berat" : score >= 44 ? "Sedang" : "Ringan";
  const deadCoral = Math.min(62, 8 + Math.round(score * 0.42 + seeded(index * 3.8) * 5));
  const rubble = Math.min(28, 3 + Math.round(score * 0.18 + seeded(index * 4.9) * 4));
  const macroAlgae = Math.min(24, 2 + Math.round(score * 0.14 + seeded(index * 6.1) * 4));
  const hardCoral = Math.max(5, 82 - deadCoral - rubble - macroAlgae);
  return [`KRS-${String(index + 1).padStart(3, "0")}`, `${site[2]} · titik kerusakan ${index + 1}`, site[0], site[1], 2018 + ((index * 5) % 9), lat.toFixed(6), lng.toFixed(6), severity, score, 10 + Math.round(seeded(index * 8.91) * 78), hardCoral, deadCoral, Math.min(58, 3 + Math.round(score * 0.34 + seeded(index * 2.3) * 7)), rubble, macroAlgae, causes[index % causes.length], "Sumber web eksternal (dummy)"];
});
writeCsv("damage-points.csv", damageHeaders, damageRows);

const restorationHeaders = ["id", "name", "province", "regency", "year", "latitude", "longitude", "method", "areaHa", "survival", "status"];
const restorationRows = Array.from({ length: 62 }, (_, index) => {
  const site = coastalSites[(index * 13 + 7) % coastalSites.length];
  const [lat, lng] = pointNear(index + 301, site[3], site[4], 0.42);
  return [`PML-${String(index + 1).padStart(3, "0")}`, `${site[2]} · pemulihan ${index + 1}`, site[0], site[1], 2019 + ((index * 3) % 8), lat.toFixed(6), lng.toFixed(6), methods[index % methods.length], (0.5 + seeded(index * 6.4) * 9.5).toFixed(1), 42 + Math.round(seeded(index * 9.7) * 54), index % 5 === 0 ? "Berjalan" : index % 3 === 0 ? "Selesai" : "Monitoring"];
});
writeCsv("restoration-points.csv", restorationHeaders, restorationRows);

const mermaidHeaders = ["id", "name", "province", "regency", "year", "latitude", "longitude", "coralCover", "fishBiomass", "bleaching", "protocol"];
const mermaidRows = Array.from({ length: 118 }, (_, index) => {
  const site = coastalSites[(index * 17 + 1) % coastalSites.length];
  const [lat, lng] = pointNear(index + 701, site[3], site[4], 0.58);
  return [`MRM-${String(index + 1).padStart(3, "0")}`, `${site[2]} · observasi ${index + 1}`, site[0], site[1], 2018 + ((index * 7) % 9), lat.toFixed(6), lng.toFixed(6), 12 + Math.round(seeded(index * 2.9) * 66), 75 + Math.round(seeded(index * 4.6) * 725), Math.round(seeded(index * 11.2) * 42), protocols[index % protocols.length]];
});
writeCsv("mermaid-points.csv", mermaidHeaders, mermaidRows);

const reefDefinitions = [
  ["TRB-01", "Hamparan Terumbu Mentawai", "Sumatera Barat", "Kab. Kep. Mentawai", 18420, "Terumbu Tepi", "Baik", 61, [[98.72,-2.78],[99.08,-1.72],[99.72,-1.28],[100.35,-1.85],[100.18,-2.74],[99.46,-3.22],[98.72,-2.78]]],
  ["TRB-02", "Hamparan Terumbu Pahawang", "Lampung", "Kab. Pesawaran", 7340, "Terumbu Tepi", "Tertekan", 28, [[104.72,-6.08],[104.94,-5.36],[105.42,-5.04],[105.88,-5.54],[105.69,-6.13],[105.12,-6.36],[104.72,-6.08]]],
  ["TRB-03", "Hamparan Terumbu Karimunjawa", "Jawa Tengah", "Kab. Jepara", 12680, "Terumbu Gosong", "Sedang", 57, [[109.72,-6.28],[109.91,-5.55],[110.48,-5.24],[111.04,-5.66],[110.88,-6.31],[110.22,-6.54],[109.72,-6.28]]],
  ["TRB-04", "Koridor Terumbu Bali–Lombok", "Bali", "Kab. Buleleng", 25350, "Terumbu Tepi", "Sedang", 48, [[113.92,-8.72],[114.36,-7.78],[115.48,-7.58],[116.54,-7.96],[116.76,-8.62],[115.62,-9.02],[114.48,-8.96],[113.92,-8.72]]],
  ["TRB-05", "Kompleks Terumbu Komodo", "Nusa Tenggara Timur", "Kab. Manggarai Barat", 21970, "Terumbu Tepi", "Baik", 79, [[118.62,-9.04],[118.76,-8.12],[119.44,-7.76],[120.18,-8.06],[120.34,-8.88],[119.58,-9.42],[118.86,-9.32],[118.62,-9.04]]],
  ["TRB-06", "Hamparan Terumbu Derawan", "Kalimantan Timur", "Kab. Berau", 28410, "Atol", "Baik", 72, [[117.42,1.38],[117.78,2.54],[118.46,3.04],[119.22,2.72],[119.48,1.86],[118.78,1.12],[117.92,1.02],[117.42,1.38]]],
  ["TRB-07", "Hamparan Terumbu Bunaken", "Sulawesi Utara", "Kota Manado", 9650, "Terumbu Tepi", "Sedang", 68, [[123.92,0.92],[124.26,1.86],[124.88,2.18],[125.38,1.66],[125.12,0.84],[124.42,0.62],[123.92,0.92]]],
  ["TRB-08", "Kompleks Terumbu Togean", "Sulawesi Tengah", "Kab. Tojo Una-Una", 30720, "Terumbu Penghalang", "Tertekan", 39, [[120.68,-1.12],[121.02,-0.18],[121.88,0.28],[122.82,-0.02],[123.08,-0.88],[122.12,-1.42],[121.22,-1.52],[120.68,-1.12]]],
  ["TRB-09", "Kompleks Terumbu Wakatobi", "Sulawesi Tenggara", "Kab. Wakatobi", 42680, "Atol", "Baik", 83, [[122.68,-6.52],[122.94,-4.82],[123.72,-4.18],[124.62,-4.86],[124.78,-6.14],[123.96,-6.92],[123.08,-7.02],[122.68,-6.52]]],
  ["TRB-10", "Hamparan Terumbu Banda", "Maluku", "Kab. Maluku Tengah", 17380, "Terumbu Tepi", "Sedang", 55, [[128.72,-5.18],[129.02,-4.18],[129.84,-3.72],[130.62,-4.22],[130.74,-5.06],[129.94,-5.62],[129.12,-5.58],[128.72,-5.18]]],
  ["TRB-11", "Kompleks Terumbu Raja Ampat", "Papua Barat Daya", "Kab. Raja Ampat", 53840, "Terumbu Gosong", "Baik", 88, [[129.12,-1.82],[129.42,0.18],[130.46,1.08],[131.58,0.42],[131.82,-1.12],[130.88,-2.16],[129.72,-2.42],[129.12,-1.82]]],
  ["TRB-12", "Hamparan Terumbu Biak", "Papua", "Kab. Biak Numfor", 22460, "Terumbu Tepi", "Tertekan", 33, [[135.18,-1.92],[135.42,-0.78],[136.22,-0.18],[137.06,-0.64],[137.24,-1.72],[136.38,-2.32],[135.52,-2.38],[135.18,-1.92]]],
];
const reefGeoJson = { type: "FeatureCollection", features: reefDefinitions.map(([id,name,province,regency,areaHa,reefType,condition,protection,coordinates]) => ({ type: "Feature", properties: { id,name,province,regency,areaHa,reefType,condition,protection }, geometry: { type: "Polygon", coordinates: [coordinates] } })) };
writeFileSync(resolve(dataDir, "coral-reefs.geojson"), JSON.stringify(reefGeoJson, null, 2) + "\n");
writeFileSync(resolve(templateDir, "coral-reefs-template.geojson"), JSON.stringify({ type: "FeatureCollection", features: [reefGeoJson.features[0]] }, null, 2) + "\n");
const datasetMeta = { label: "Data demonstrasi", badge: "DATA DUMMY", source: "Peta habitat nasional (dummy)", note: "seluruh data pada versi ini bersifat dummy", files: { damage: "/data/damage-points.csv", restoration: "/data/restoration-points.csv", mermaid: "/data/mermaid-points.csv", reefs: "/data/coral-reefs.geojson" } };
writeFileSync(resolve(dataDir, "dataset.json"), JSON.stringify(datasetMeta, null, 2) + "\n");
writeFileSync(resolve(templateDir, "dataset-template.json"), JSON.stringify({ label: "Data resmi", badge: "DATA AKTIF", source: "Nama instansi/sumber data", note: "menggunakan data terumbu karang yang diperbarui oleh instansi", files: { damage: "/data/damage-points.csv", restoration: "/data/restoration-points.csv", mermaid: "/data/mermaid-points.csv", reefs: "/data/coral-reefs.geojson" } }, null, 2) + "\n");

console.log("Demo data and editable templates generated.");
