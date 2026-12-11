"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import type * as LeafletTypes from "leaflet";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Database,
  Download,
  Layers3,
  LocateFixed,
  MapPinned,
  RefreshCw,
  Search,
  Share2,
  SlidersHorizontal,
  Target,
  X,
} from "lucide-react";
import { assetUrl, field, loadCsv, loadGeoJson, numericField, type CsvRow, type GeoJsonFeature } from "./dataLoader";

type LayerKey = "damage" | "restoration" | "reef" | "mermaid";
type TableMode = "restoration" | "damage";
type Severity = "Ringan" | "Sedang" | "Berat" | "Kritis";
type ReefCondition = "Baik" | "Sedang" | "Tertekan" | "Tidak Diketahui";
type ReefType = string;
type CoralStatus = "Sangat Baik" | "Baik" | "Sedang" | "Buruk" | "Sangat Buruk";
type BleachingLevel = "Tidak terdeteksi" | "Rendah" | "Sedang" | "Tinggi";

type BasePoint = {
  id: string;
  name: string;
  province: string;
  regency: string;
  lat: number;
  lng: number;
  year: number;
};

type DamagePoint = BasePoint & {
  layer: "damage";
  severity: Severity;
  classification: CoralStatus;
  score: number;
  coralLoss: number;
  hardCoral: number;
  deadCoral: number;
  bleaching: number;
  rubble: number;
  macroAlgae: number;
  cause: string;
  source: string;
};

type RestorationPoint = BasePoint & {
  layer: "restoration";
  method: string;
  areaHa: number;
  areaM2: number;
  mediaCount: string;
  seedlingCount: number;
  seedType: string;
  remarks: string;
  survival: number;
  status: string;
};

type MermaidPoint = BasePoint & {
  layer: "mermaid";
  bleaching: number;
  bleaching20to50: number;
  bleaching50to80: number;
  bleaching80to100: number;
  recentlyDead: number;
  bleachingLevel: BleachingLevel;
  reefType: string;
  reefZone: string;
  month: number;
  day: number;
  tide: string;
  visibility: string;
};

type ReefPolygon = {
  id: string;
  layer: "reef";
  name: string;
  province: string;
  regency: string;
  areaHa: number;
  reefType: ReefType;
  condition: ReefCondition;
  protection: number;
  coordinates: [number, number][][];
};

type PointRecord = DamagePoint | RestorationPoint | MermaidPoint;
type MapRecord = PointRecord | ReefPolygon;

type PriorityRow = {
  name: string;
  province: string;
  lat: number;
  lng: number;
  damage: number;
  restoration: "Belum ada" | "Terbatas" | "Ada";
  reef: ReefCondition;
  mermaidBleaching: number;
  score: number;
  action: string;
};

type DamageSummary = {
  name: string;
  count: number;
  share: number;
  critical: number;
  hardCoral: number;
  deadCoral: number;
  bleaching: number;
  rubble: number;
  macroAlgae: number;
  lat: number;
  lng: number;
};

type RegencyProfile = {
  scope: "province" | "regency";
  regency: string;
  province: string;
  siteName: string;
  lat: number;
  lng: number;
  reefArea: number;
  dominantType: ReefType | null;
  condition: ReefCondition | null;
  damageCount: number;
  criticalCount: number;
  restorationCount: number;
  restorationArea: number;
  hardCoral: number;
  deadCoral: number;
  bleaching: number;
  meanMermaidBleaching: number;
  insight: string;
};

type SiteIndex = {
  province: string;
  regency: string;
  siteName: string;
  lat: number;
  lng: number;
};

type DatasetMeta = {
  label: string;
  badge: string;
  source: string;
  note: string;
  files?: {
    damage?: string;
    restoration?: string;
    mermaid?: string;
    reefs?: string;
  };
};

const layerMeta: Record<LayerKey, { label: string; description: string; color: string }> = {
  restoration: { label: "Pemulihan KLH", description: "Lokasi kegiatan pemulihan", color: "#31d7c5" },
  damage: { label: "Kerusakan", description: "Tingkat dan penyebab kerusakan", color: "#ff6659" },
  reef: { label: "Habitat Bentik NTB", description: "Poligon klasifikasi habitat pesisir NTB", color: "#35b8ff" },
  mermaid: { label: "MERMAID Bleaching", description: "Observasi intensitas pemutihan", color: "#bd8cff" },
};

const layerOrder: LayerKey[] = ["restoration", "damage", "reef", "mermaid"];

const severityColors: Record<Severity, string> = {
  Ringan: "#ffd166",
  Sedang: "#ff9f43",
  Berat: "#ff654f",
  Kritis: "#d93645",
};

const reefColors: Record<ReefCondition, string> = {
  Baik: "#31d7c5",
  Sedang: "#f0be49",
  Tertekan: "#ff6659",
  "Tidak Diketahui": "#78919e",
};

const reefTypeColors: Record<string, string> = {
  "Coral/Algae": "#23d7c1",
  Seagrass: "#45bf69",
  Rock: "#889aa5",
  Rubble: "#ff795f",
  Sand: "#e7bd61",
  "Microalgal Mats": "#a97bec",
};

const coralStatusColors: Record<CoralStatus, string> = {
  "Sangat Baik": "#3f9ee8",
  Baik: "#4fc477",
  Sedang: "#f0b429",
  Buruk: "#ff7a2f",
  "Sangat Buruk": "#df4b4b",
};

const coralStatuses = Object.keys(coralStatusColors) as CoralStatus[];

const bleachingColors: Record<BleachingLevel, string> = {
  "Tidak terdeteksi": "#56d6e5",
  Rendah: "#9d7cff",
  Sedang: "#d951bd",
  Tinggi: "#ff9b45",
};

function bleachingLevel(value: number): BleachingLevel {
  if (value <= 0) return "Tidak terdeteksi";
  if (value < 5) return "Rendah";
  if (value < 15) return "Sedang";
  return "Tinggi";
}

function coralStatus(score: number): CoralStatus {
  if (score < 38) return "Sangat Baik";
  if (score < 52) return "Baik";
  if (score < 66) return "Sedang";
  if (score < 82) return "Buruk";
  return "Sangat Buruk";
}

function normalizeSeverity(value: string, score: number): Severity {
  const match = (["Ringan", "Sedang", "Berat", "Kritis"] as Severity[]).find((item) => item.toLowerCase() === value.toLowerCase());
  return match ?? (score >= 82 ? "Kritis" : score >= 64 ? "Berat" : score >= 44 ? "Sedang" : "Ringan");
}

function normalizeCoralClassification(value: string, score: number): CoralStatus {
  const aliases: Record<string, CoralStatus> = {
    "baik sekali": "Sangat Baik",
    "sangat baik": "Sangat Baik",
    baik: "Baik",
    sedang: "Sedang",
    buruk: "Buruk",
    "sangat buruk": "Sangat Buruk",
  };
  return aliases[value.trim().toLowerCase()] ?? coralStatus(score);
}

function severityFromClassification(classification: CoralStatus): Severity {
  if (classification === "Sangat Buruk") return "Kritis";
  if (classification === "Buruk") return "Berat";
  if (classification === "Sedang") return "Sedang";
  return "Ringan";
}

function compactName(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]/g, "");
}

function canonicalProvince(value: string) {
  const label = value.trim() || "Tanpa Provinsi";
  const aliases: Record<string, string> = {
    bangkabelitung: "Kepulauan Bangka Belitung",
    kepulauanbangkabelitung: "Kepulauan Bangka Belitung",
    kalimantanbarat: "Kalimantan Barat",
    kalimantantimur: "Kalimantan Timur",
    sulawesitenggara: "Sulawesi Tenggara",
  };
  return aliases[compactName(label)] ?? label;
}

function sameProvince(first: string, second: string) {
  return compactName(canonicalProvince(first)) === compactName(canonicalProvince(second));
}

function adminNameParts(value: string) {
  const text = value.toLowerCase().trim();
  const kind = /^(kota)\b/.test(text) ? "kota" : /^(kabupaten|kab\.?)(\s|$)/.test(text) ? "kabupaten" : "";
  const core = compactName(text.replace(/^(kabupaten|kab\.?|kota)\s*/, ""));
  return { kind, core };
}

function sameRegency(first: string, second: string) {
  const a = adminNameParts(first);
  const b = adminNameParts(second);
  return Boolean(a.core && a.core === b.core && (!a.kind || !b.kind || a.kind === b.kind));
}

function normalizeCondition(value: unknown): ReefCondition {
  const text = String(value ?? "").trim().toLowerCase();
  if (text === "baik") return "Baik";
  if (text === "sedang") return "Sedang";
  if (text === "tertekan" || text === "buruk") return "Tertekan";
  return "Tidak Diketahui";
}

function damageFromRow(row: CsvRow, index: number): DamagePoint {
  const sourceClassification = field(row, ["classification", "klasifikasi", "klasifikasi status", "severity", "kondisi"]);
  const hardCoral = numericField(row, ["hardcoral", "hard coral", "hc"]);
  const suppliedScore = numericField(row, ["score", "skor", "perhitungan kualitas"], hardCoral);
  const ecologicalLabels = ["baik sekali", "sangat baik", "baik", "sedang", "buruk", "sangat buruk"];
  const isEcologicalClassification = ecologicalLabels.includes(sourceClassification.toLowerCase());
  const classification = normalizeCoralClassification(sourceClassification, suppliedScore);
  const score = isEcologicalClassification ? Math.round(Math.max(0, Math.min(100, 100 - suppliedScore))) : suppliedScore;
  const deadCoral = numericField(row, ["deadcoral", "dead coral", "dc/dc_b", "dc"])
    + numericField(row, ["deadcoralwithalgae", "dead coral with algae", "dca"]);
  return {
    id: field(row, ["id", "objectid", "fid", "no"], `KRS-${index + 1}`), layer: "damage",
    name: field(row, ["name", "nama", "lokasi"], `Titik kerusakan ${index + 1}`),
    province: canonicalProvince(field(row, ["province", "provinsi"], "Tanpa Provinsi")),
    regency: field(row, ["regency", "kabupaten kota", "kabupaten/kota", "daerah"], "Tanpa Kabupaten/Kota"),
    year: numericField(row, ["year", "tahun"], 0),
    lat: numericField(row, ["latitude", "lat", "y"], Number.NaN), lng: numericField(row, ["longitude", "longtitude", "lng", "lon", "x"], Number.NaN),
    severity: isEcologicalClassification ? severityFromClassification(classification) : normalizeSeverity(sourceClassification, score),
    classification, score,
    coralLoss: numericField(row, ["coralloss", "kehilangan karang"], Math.max(0, 100 - hardCoral)),
    hardCoral, deadCoral,
    bleaching: numericField(row, ["bleaching", "pemutihan"]), rubble: numericField(row, ["rubble", "r"]),
    macroAlgae: numericField(row, ["macroalgae", "fleshy seawed", "fleshy seaweed", "fs/ma", "ma"]), cause: field(row, ["cause", "penyebab"], "Belum tersedia"),
    source: field(row, ["source", "sumber"], "Data pengguna"),
  };
}

function restorationFromRow(row: CsvRow, index: number): RestorationPoint {
  const id = field(row, ["id", "objectid", "fid", "no"], `PML-${index + 1}`);
  const regency = field(row, ["regency", "kabupaten kota", "kabupaten/kota", "daerah"], "Tanpa Kabupaten/Kota");
  const suppliedAreaHa = numericField(row, ["areaha", "luas ha"]);
  const areaM2 = numericField(row, ["luas penanaman (m2)", "luaspenanamanm2", "luas_penanaman", "luas penanaman"]);
  return {
    id, layer: "restoration",
    name: field(row, ["name", "nama", "lokasi"], `${regency} · ${id}`),
    province: canonicalProvince(field(row, ["province", "provinsi"], "Tanpa Provinsi")),
    regency,
    year: numericField(row, ["year", "tahun", "tahun pemulihan"], new Date().getFullYear()),
    lat: numericField(row, ["latitude", "lat", "y"], Number.NaN), lng: numericField(row, ["longitude", "lng", "lon", "x"], Number.NaN),
    method: field(row, ["method", "metode", "jenis media"], "Belum tersedia"),
    areaHa: suppliedAreaHa || areaM2 / 10000,
    areaM2,
    mediaCount: field(row, ["jumlah media"], "Belum tersedia"),
    seedlingCount: numericField(row, ["jumlah bibit"]),
    seedType: field(row, ["jenis bibit"], "Belum tersedia"),
    remarks: field(row, ["remarks", "catatan"], "—"),
    survival: numericField(row, ["survival", "survival rate"], Number.NaN),
    status: field(row, ["status"], "Data historis"),
  };
}

function mermaidFromRow(row: CsvRow, index: number): MermaidPoint {
  const bleaching20to50 = numericField(row, ["Percent 20-50% bleached average", "bleached 20-50", "bleaching 20-50"]);
  const bleaching50to80 = numericField(row, ["Percent 50%-80% bleached average", "bleached 50-80", "bleaching 50-80"]);
  const bleaching80to100 = numericField(row, ["Percent 80-100% bleached average", "bleached 80-100", "bleaching 80-100"]);
  const bleaching = Number((bleaching20to50 + bleaching50to80 + bleaching80to100).toFixed(1));
  const site = field(row, ["site", "name", "nama", "lokasi"], `Observasi MERMAID ${index + 1}`);
  return {
    id: field(row, ["id", "objectid", "fid", "no"], `MRM-${index + 1}`), layer: "mermaid",
    name: site,
    province: canonicalProvince(field(row, ["province", "provinsi"], "Wilayah MERMAID")),
    regency: field(row, ["regency", "kabupaten kota", "kabupaten/kota", "daerah"], site),
    year: numericField(row, ["year", "tahun"], new Date().getFullYear()),
    lat: numericField(row, ["latitude", "lat", "y"], Number.NaN), lng: numericField(row, ["longitude", "lng", "lon", "x"], Number.NaN),
    bleaching,
    bleaching20to50,
    bleaching50to80,
    bleaching80to100,
    recentlyDead: numericField(row, ["Percent recently dead average", "recently dead"]),
    bleachingLevel: bleachingLevel(bleaching),
    reefType: field(row, ["Reef type", "tipe terumbu"], "Tidak tersedia"),
    reefZone: field(row, ["Reef zone", "zona terumbu"], "Tidak tersedia"),
    month: numericField(row, ["month", "bulan"]),
    day: numericField(row, ["day", "hari"]),
    tide: field(row, ["tide", "pasang surut"], "Tidak tersedia"),
    visibility: field(row, ["visibility", "jarak pandang"], "Tidak tersedia"),
  };
}

function property(feature: GeoJsonFeature, aliases: string[], fallback: unknown = "") {
  const entries = Object.entries(feature.properties).map(([key, value]) => [key.toLowerCase().replace(/[^a-z0-9]/g, ""), value] as const);
  for (const alias of aliases) {
    const key = alias.toLowerCase().replace(/[^a-z0-9]/g, "");
    const match = entries.find(([candidate]) => candidate === key);
    if (match && match[1] !== null && match[1] !== "") return match[1];
  }
  return fallback;
}

function polygonParts(feature: GeoJsonFeature): [number, number][][] {
  const polygons = feature.geometry.type === "Polygon"
    ? [feature.geometry.coordinates as number[][][]]
    : feature.geometry.coordinates as number[][][][];
  return polygons.map((polygon) => (polygon[0] ?? []).map(([lng, lat]) => [lat, lng] as [number, number])).filter((ring) => ring.length >= 3);
}

function approximateAreaHa(parts: [number, number][][]) {
  const radius = 6378137;
  const area = parts.reduce((total, ring) => {
    let sum = 0;
    for (let index = 0; index < ring.length; index += 1) {
      const [lat1, lng1] = ring[index];
      const [lat2, lng2] = ring[(index + 1) % ring.length];
      sum += (lng2 - lng1) * Math.PI / 180 * (2 + Math.sin(lat1 * Math.PI / 180) + Math.sin(lat2 * Math.PI / 180));
    }
    return total + Math.abs(sum * radius * radius / 2);
  }, 0);
  return Number((area / 10000).toFixed(2));
}

function reefFromFeature(feature: GeoJsonFeature, index: number): ReefPolygon {
  const coordinates = polygonParts(feature);
  const suppliedArea = Number(property(feature, ["areaHa", "luasHa", "luas"], 0));
  const reefType = String(property(feature, ["reefType", "tipeTerumbu", "tipe", "class"], "Belum diklasifikasikan"));
  return {
    id: String(property(feature, ["id", "objectid", "fid"], `TRB-${index + 1}`)), layer: "reef",
    name: String(property(feature, ["name", "nama"], `${reefType} NTB ${index + 1}`)),
    province: canonicalProvince(String(property(feature, ["province", "provinsi"], "Nusa Tenggara Barat"))),
    regency: String(property(feature, ["regency", "kabupatenKota", "daerah"], "Wilayah NTB")),
    areaHa: Number.isFinite(suppliedArea) && suppliedArea > 0 ? suppliedArea : approximateAreaHa(coordinates),
    reefType,
    condition: normalizeCondition(property(feature, ["condition", "kondisi", "status"])),
    protection: Number(property(feature, ["protection", "perlindungan"], 0)) || 0,
    coordinates,
  };
}

const numberFormat = new Intl.NumberFormat("id-ID");

function Toggle({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return <button className={`toggle ${active ? "on" : ""}`} onClick={onClick} aria-label={`${active ? "Sembunyikan" : "Tampilkan"} ${label}`} aria-pressed={active}><span /></button>;
}

function symbolClass(layer: LayerKey) {
  return `symbol symbol-${layer}`;
}

function recordTitle(record: MapRecord) {
  return layerMeta[record.layer].label;
}

function summarizeDamage(points: DamagePoint[], field: "province" | "regency"): DamageSummary | null {
  if (!points.length) return null;
  const groups = new Map<string, DamagePoint[]>();
  points.forEach((point) => groups.set(point[field], [...(groups.get(point[field]) ?? []), point]));
  const [name, rows] = [...groups.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  const average = (key: "hardCoral" | "deadCoral" | "bleaching" | "rubble" | "macroAlgae") => Math.round(rows.reduce((sum, row) => sum + row[key], 0) / rows.length);
  return {
    name,
    count: rows.length,
    share: Math.round((rows.length / points.length) * 100),
    critical: rows.filter((row) => row.severity === "Kritis").length,
    hardCoral: average("hardCoral"),
    deadCoral: average("deadCoral"),
    bleaching: average("bleaching"),
    rubble: average("rubble"),
    macroAlgae: average("macroAlgae"),
    lat: rows.reduce((sum, row) => sum + row.lat, 0) / rows.length,
    lng: rows.reduce((sum, row) => sum + row.lng, 0) / rows.length,
  };
}

function ConditionCompare({ label, provinceValue, regencyValue, tone }: { label: string; provinceValue: number; regencyValue: number; tone: string }) {
  return <div className="condition-compare"><span>{label}</span><div><i><em style={{ width: `${Math.min(100, provinceValue)}%`, background: tone }} /></i><b>{provinceValue}%</b></div><div><i><em style={{ width: `${Math.min(100, regencyValue)}%`, background: tone }} /></i><b>{regencyValue}%</b></div></div>;
}

function HotspotBox({ province, regency, onProvinceFocus, onRegencyFocus }: { province: DamageSummary; regency: DamageSummary; onProvinceFocus: () => void; onRegencyFocus: () => void }) {
  return (
    <article className="hotspot-box">
      <div className="place-sequence">
        <button className="place-block province" onClick={onProvinceFocus}><span>PROVINSI TERTINGGI</span><h3>{province.name}</h3><p><b>{province.count}</b> titik · {province.share}% data aktif · <strong>{province.critical} kritis</strong></p><small><LocateFixed size={12} />Lihat provinsi</small></button>
        <ChevronRight size={20} />
        <button className="place-block regency" onClick={onRegencyFocus}><span>KABUPATEN/KOTA TERTINGGI</span><h3>{regency.name}</h3><p><b>{regency.count}</b> titik · {regency.share}% data aktif · <strong>{regency.critical} kritis</strong></p><small><LocateFixed size={12} />Lihat kabupaten/kota</small></button>
      </div>
      <div className="condition-comparison">
        <div className="comparison-label"><span>INDIKATOR KONDISI</span><b>{province.name}</b><b>{regency.name}</b></div>
        <ConditionCompare label="Hard coral (HC)" provinceValue={province.hardCoral} regencyValue={regency.hardCoral} tone="#31d7c5" />
        <ConditionCompare label="Dead coral" provinceValue={province.deadCoral} regencyValue={regency.deadCoral} tone="#ff6659" />
        <ConditionCompare label="Bleaching" provinceValue={province.bleaching} regencyValue={regency.bleaching} tone="#ff9f43" />
        <ConditionCompare label="Rubble (R)" provinceValue={province.rubble} regencyValue={regency.rubble} tone="#f0be49" />
        <ConditionCompare label="Macroalgae" provinceValue={province.macroAlgae} regencyValue={regency.macroAlgae} tone="#bd8cff" />
      </div>
    </article>
  );
}

export default function Home() {
  const mapNode = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletTypes.Map | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const groupsRef = useRef<Record<LayerKey, LeafletTypes.LayerGroup> | null>(null);
  const featureRefs = useRef<Map<string, LeafletTypes.Layer>>(new Map());
  const [mapReady, setMapReady] = useState(false);
  const [damagePoints, setDamagePoints] = useState<DamagePoint[]>([]);
  const [restorationPoints, setRestorationPoints] = useState<RestorationPoint[]>([]);
  const [mermaidPoints, setMermaidPoints] = useState<MermaidPoint[]>([]);
  const [reefPolygons, setReefPolygons] = useState<ReefPolygon[]>([]);
  const [datasetMeta, setDatasetMeta] = useState<DatasetMeta>({ label: "Empat layer data aktual", badge: "DATA AKTUAL", source: "Data terumbu karang terintegrasi", note: "seluruh layer menggunakan data unggahan aktual pengguna" });
  const [activeLayers, setActiveLayers] = useState<Record<LayerKey, boolean>>({ damage: true, restoration: true, reef: true, mermaid: true });
  const [layerPanelOpen, setLayerPanelOpen] = useState(false);
  const [province, setProvince] = useState("Semua Provinsi");
  const [year, setYear] = useState(2026);
  const [search, setSearch] = useState("");
  const [selectedRegency, setSelectedRegency] = useState("");
  const [selectedProvinceProfile, setSelectedProvinceProfile] = useState("");
  const [selected, setSelected] = useState<MapRecord | null>(null);
  const [tableMode, setTableMode] = useState<TableMode>("restoration");
  const [toast, setToast] = useState("");

  const siteIndex = useMemo<SiteIndex[]>(() => {
    const sites: Array<{ province: string; regency: string; names: string[]; lat: number; lng: number; count: number }> = [];
    const addSite = (provinceName: string, regencyName: string, name: string, lat: number, lng: number) => {
      if (!regencyName) return;
      let current = sites.find((site) => sameProvince(site.province, provinceName) && sameRegency(site.regency, regencyName));
      if (!current) {
        current = { province: canonicalProvince(provinceName), regency: regencyName.trim(), names: [], lat: 0, lng: 0, count: 0 };
        sites.push(current);
      } else if (!adminNameParts(current.regency).kind && adminNameParts(regencyName).kind) current.regency = regencyName.trim();
      current.names.push(name.split(" · ")[0]); current.lat += lat; current.lng += lng; current.count += 1;
    };
    [...damagePoints, ...restorationPoints, ...mermaidPoints].forEach((item) => addSite(item.province, item.regency, item.name, item.lat, item.lng));
    reefPolygons.forEach((reef) => {
      const coordinates = reef.coordinates.flat();
      if (!coordinates.length) return;
      const lat = coordinates.reduce((sum, item) => sum + item[0], 0) / coordinates.length;
      const lng = coordinates.reduce((sum, item) => sum + item[1], 0) / coordinates.length;
      addSite(reef.province, reef.regency, reef.name.replace(/^(Hamparan|Kompleks|Koridor) Terumbu\s*/i, ""), lat, lng);
    });
    return sites.map((site) => ({
      province: site.province, regency: site.regency,
      siteName: site.names.find(Boolean) ?? site.regency,
      lat: site.lat / site.count, lng: site.lng / site.count,
    })).sort((a, b) => a.regency.localeCompare(b.regency));
  }, [damagePoints, mermaidPoints, reefPolygons, restorationPoints]);
  const provinces = useMemo(() => [...new Set(siteIndex.map((site) => canonicalProvince(site.province)))].sort(), [siteIndex]);
  const regencies = useMemo(() => siteIndex.map((site) => ({ province: site.province, regency: site.regency, siteName: site.siteName })), [siteIndex]);
  const damage = useMemo(() => damagePoints.filter((item) => (province === "Semua Provinsi" || sameProvince(item.province, province)) && (!item.year || item.year <= year)), [damagePoints, province, year]);
  const restoration = useMemo(() => restorationPoints.filter((item) => (province === "Semua Provinsi" || sameProvince(item.province, province)) && item.year <= year), [province, restorationPoints, year]);
  const mermaid = useMemo(() => mermaidPoints.filter((item) => (province === "Semua Provinsi" || sameProvince(item.province, province)) && item.year <= year), [mermaidPoints, province, year]);
  const reefs = useMemo(() => reefPolygons.filter((item) => province === "Semua Provinsi" || sameProvince(item.province, province)), [province, reefPolygons]);

  const layerCounts: Record<LayerKey, number> = { damage: damage.length, restoration: restoration.length, reef: reefs.length, mermaid: mermaid.length };
  const criticalCount = damage.filter((item) => item.severity === "Kritis").length;
  const meanMermaidBleaching = mermaid.length ? Number((mermaid.reduce((sum, item) => sum + item.bleaching, 0) / mermaid.length).toFixed(1)) : 0;
  const topProvince = useMemo(() => summarizeDamage(damage, "province"), [damage]);
  const topRegency = useMemo(() => summarizeDamage(damage, "regency"), [damage]);
  const activeLayerCount = Object.values(activeLayers).filter(Boolean).length;
  const statusStats = useMemo(() => {
    const total = damage.length;
    return coralStatuses.map((label) => {
      const count = damage.filter((item) => item.classification === label).length;
      return { label, count, percent: total ? Math.round((count / total) * 100) : 0, color: coralStatusColors[label] };
    });
  }, [damage]);
  const pieGradient = useMemo(() => {
    if (!damage.length) return "conic-gradient(#17303d 0 100%)";
    let cursor = 0;
    return `conic-gradient(${statusStats.map((item) => {
      const start = cursor;
      cursor += (item.count / damage.length) * 100;
      return `${item.color} ${start}% ${cursor}%`;
    }).join(", ")})`;
  }, [damage.length, statusStats]);
  const restorationRows = restoration.slice(0, 12);
  const damageTableRows = damage.slice(0, 12);
  const priorityRows = useMemo<PriorityRow[]>(() => siteIndex.map((site) => {
    const matchesSite = (item: { province: string; regency: string }) => sameProvince(item.province, site.province) && sameRegency(item.regency, site.regency);
    const damageRows = damagePoints.filter((item) => matchesSite(item) && (!item.year || item.year <= year));
    const restorationRowsForSite = restorationPoints.filter((item) => matchesSite(item) && item.year <= year);
    const reefRows = reefPolygons.filter(matchesSite);
    const mermaidRowsForSite = mermaidPoints.filter((item) => matchesSite(item) && item.year <= year);
    const averageDamage = damageRows.length ? Math.round(damageRows.reduce((sum, item) => sum + item.score, 0) / damageRows.length) : 0;
    const mermaidBleaching = mermaidRowsForSite.length ? Number((mermaidRowsForSite.reduce((sum, item) => sum + item.bleaching, 0) / mermaidRowsForSite.length).toFixed(1)) : 0;
    const reef = reefRows.length ? [...reefRows].sort((a, b) => b.areaHa - a.areaHa)[0].condition : "Sedang";
    const responseGap = damageRows.length ? Math.max(0, 1 - restorationRowsForSite.length / damageRows.length) : 0;
    const score = Math.min(100, Math.round(averageDamage * .55 + responseGap * 25 + (reef === "Tertekan" ? 12 : 0) + Math.min(12, mermaidBleaching * .5)));
    const restorationStatus: PriorityRow["restoration"] = restorationRowsForSite.length === 0 ? "Belum ada" : restorationRowsForSite.length < Math.max(2, damageRows.length / 2) ? "Terbatas" : "Ada";
    const action = damageRows.length === 0 ? "Lengkapi survei kerusakan untuk menetapkan kebutuhan" : restorationStatus === "Belum ada" ? "Verifikasi lapangan dan siapkan intervensi" : reef === "Tertekan" ? "Kurangi tekanan dan perluas pemulihan" : "Evaluasi efektivitas dan lanjutkan monitoring";
    return { name: site.siteName, province: site.province, lat: site.lat, lng: site.lng, damage: averageDamage, restoration: restorationStatus, reef, mermaidBleaching, score, action };
  }).filter((row) => row.damage > 0 || row.mermaidBleaching > 0).sort((a, b) => b.score - a.score).slice(0, 5), [damagePoints, mermaidPoints, reefPolygons, restorationPoints, siteIndex, year]);
  const regencyProfile = useMemo<RegencyProfile | null>(() => {
    const scope = selectedProvinceProfile ? "province" : "regency";
    const site = selectedProvinceProfile
      ? siteIndex.find((item) => sameProvince(item.province, selectedProvinceProfile))
      : siteIndex.find((item) => sameRegency(item.regency, selectedRegency) && (province === "Semua Provinsi" || sameProvince(item.province, province)));
    if (!site) return null;
    const profileProvince = selectedProvinceProfile || site.province;
    const matchesRegion = (item: { province: string; regency: string }) => sameProvince(item.province, profileProvince)
      && (scope === "province" || sameRegency(item.regency, site.regency));
    const damageRows = damagePoints.filter((item) => matchesRegion(item) && (!item.year || item.year <= year));
    const restorationRowsForRegency = restorationPoints.filter((item) => matchesRegion(item) && item.year <= year);
    const mermaidRows = mermaidPoints.filter((item) => matchesRegion(item) && item.year <= year);
    const reefRows = reefPolygons.filter(matchesRegion);
    const matchingSites = siteIndex.filter((item) => sameProvince(item.province, profileProvince) && (scope === "province" || sameRegency(item.regency, site.regency)));
    const centerLat = matchingSites.reduce((sum, item) => sum + item.lat, 0) / Math.max(1, matchingSites.length);
    const centerLng = matchingSites.reduce((sum, item) => sum + item.lng, 0) / Math.max(1, matchingSites.length);
    const reefArea = reefRows.reduce((sum, item) => sum + item.areaHa, 0);
    const typeAreas = new Map<ReefType, number>();
    const conditionAreas = new Map<ReefCondition, number>();
    reefRows.forEach((item) => {
      typeAreas.set(item.reefType, (typeAreas.get(item.reefType) ?? 0) + item.areaHa);
      conditionAreas.set(item.condition, (conditionAreas.get(item.condition) ?? 0) + item.areaHa);
    });
    const dominantType = [...typeAreas.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const dominantCondition = [...conditionAreas.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const average = (field: "hardCoral" | "deadCoral" | "bleaching") => damageRows.length ? Math.round(damageRows.reduce((sum, item) => sum + item[field], 0) / damageRows.length) : 0;
    const meanBleaching = mermaidRows.length ? Number((mermaidRows.reduce((sum, item) => sum + item.bleaching, 0) / mermaidRows.length).toFixed(1)) : 0;
    const criticalCountForRegency = damageRows.filter((item) => item.severity === "Kritis").length;
    const insight = !reefRows.length
      ? "Poligon terumbu belum tersedia. Wilayah ini menjadi prioritas pelengkapan data habitat sebelum analisis luas digunakan untuk keputusan."
      : criticalCountForRegency > 0 || damageRows.length > Math.max(1, restorationRowsForRegency.length * 2)
        ? "Tekanan terumbu lebih besar daripada respons pemulihan. Prioritaskan verifikasi lapangan dan penambahan lokasi intervensi."
        : restorationRowsForRegency.length
          ? "Respons pemulihan sudah tersedia. Fokus berikutnya adalah mengevaluasi hasil intervensi dan perubahan tutupan karang."
          : "Habitat terumbu sudah terpetakan, tetapi belum ada titik pemulihan aktif. Perlu penilaian kebutuhan intervensi."
    return {
      scope,
      regency: scope === "province" ? canonicalProvince(profileProvince) : site.regency,
      province: canonicalProvince(profileProvince),
      siteName: scope === "province" ? `${matchingSites.length} kabupaten/kota terdeteksi` : site.siteName,
      lat: centerLat, lng: centerLng,
      reefArea, dominantType, condition: dominantCondition,
      damageCount: damageRows.length, criticalCount: criticalCountForRegency,
      restorationCount: restorationRowsForRegency.length,
      restorationArea: Number(restorationRowsForRegency.reduce((sum, item) => sum + item.areaHa, 0).toFixed(1)),
      hardCoral: average("hardCoral"), deadCoral: average("deadCoral"), bleaching: average("bleaching"),
      meanMermaidBleaching: meanBleaching, insight,
    };
  }, [damagePoints, mermaidPoints, province, reefPolygons, restorationPoints, selectedProvinceProfile, selectedRegency, siteIndex, year]);

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      try {
        const metadataResponse = await fetch(assetUrl("/data/dataset.json"), { cache: "no-store" });
        if (!metadataResponse.ok) throw new Error("Tidak dapat membaca metadata dataset");
        const metadata = await metadataResponse.json() as DatasetMeta;
        const files = {
          damage: metadata.files?.damage ?? "/data/damage-points.csv",
          restoration: metadata.files?.restoration ?? "/data/restoration-points.csv",
          mermaid: metadata.files?.mermaid ?? "/data/mermaid-points.csv",
          reefs: metadata.files?.reefs ?? "/data/coral-reefs.geojson",
        };
        const [damageRows, restorationRowsData, mermaidRowsData, reefFeatures] = await Promise.all([
          loadCsv(files.damage), loadCsv(files.restoration), loadCsv(files.mermaid), loadGeoJson(files.reefs),
        ]);
        if (cancelled) return;
        setDamagePoints(damageRows.map(damageFromRow).filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng)));
        setRestorationPoints(restorationRowsData.map(restorationFromRow).filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng)));
        setMermaidPoints(mermaidRowsData.map(mermaidFromRow).filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng)));
        setReefPolygons(reefFeatures.map(reefFromFeature).filter((item) => item.coordinates.length > 0));
        setDatasetMeta(metadata);
      } catch (error: unknown) {
        if (cancelled) return;
        setToast(error instanceof Error ? error.message : "Data belum dapat dimuat");
        window.setTimeout(() => setToast(""), 3500);
      }
    }
    loadData();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function setupMap() {
      if (!mapNode.current || mapRef.current) return;
      const Leaflet = await import("leaflet");
      if (cancelled || !mapNode.current) return;
      const map = Leaflet.map(mapNode.current, { center: [-2.55, 118.2], zoom: 4, minZoom: 3, maxZoom: 18, zoomControl: false, preferCanvas: true });
      const satellite = Leaflet.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { attribution: "Tiles © Esri", maxZoom: 18 }).addTo(map);
      const dark = Leaflet.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", { attribution: "© OpenStreetMap © CARTO", maxZoom: 18 });
      Leaflet.control.layers({ "Citra satelit": satellite, "Peta gelap": dark }, undefined, { position: "bottomleft" }).addTo(map);
      Leaflet.control.zoom({ position: "bottomright" }).addTo(map);
      Leaflet.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);
      const groups: Record<LayerKey, LeafletTypes.LayerGroup> = {
        damage: Leaflet.layerGroup().addTo(map),
        restoration: Leaflet.layerGroup().addTo(map),
        reef: Leaflet.layerGroup().addTo(map),
        mermaid: Leaflet.layerGroup().addTo(map),
      };
      mapRef.current = map;
      leafletRef.current = Leaflet;
      groupsRef.current = groups;
      setMapReady(true);
    }
    setupMap();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      groupsRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapReady || !leafletRef.current || !groupsRef.current) return;
    const Leaflet = leafletRef.current;
    const groups = groupsRef.current;
    Object.values(groups).forEach((group) => group.clearLayers());
    featureRefs.current.clear();

    if (activeLayers.reef) {
      reefs.forEach((reef) => {
        const color = reefTypeColors[reef.reefType] ?? reefColors[reef.condition];
        const polygon = Leaflet.polygon(reef.coordinates, { color, fillColor: color, fillOpacity: 0.42, opacity: 0.8, weight: 0.7 });
        polygon.bindPopup(`<div class="map-popup"><span>POLIGON HABITAT NTB</span><b>${reef.name}</b><dl><dt>Kelas habitat</dt><dd>${reef.reefType}</dd><dt>Kondisi</dt><dd>${reef.condition}</dd><dt>Luas</dt><dd>${numberFormat.format(reef.areaHa)} ha</dd><dt>Sumber</dt><dd>${datasetMeta.source}</dd></dl></div>`);
        polygon.bindTooltip(reef.name, { sticky: true, className: "reef-tooltip" });
        polygon.on("click", () => setSelected(reef));
        polygon.addTo(groups.reef);
        featureRefs.current.set(reef.id, polygon);
      });
    }

    if (activeLayers.damage) {
      damage.forEach((point) => {
        const color = severityColors[point.severity];
        const icon = Leaflet.divIcon({ html: `<span class="map-dot damage-dot" style="--dot-color:${color}"></span>`, className: "map-icon", iconSize: [12, 12], iconAnchor: [6, 6] });
        const marker = Leaflet.marker([point.lat, point.lng], { icon, title: point.name });
        marker.bindPopup(`<div class="map-popup"><span>TITIK KERUSAKAN</span><b>${point.name}</b><dl><dt>Kondisi</dt><dd style="color:${color}">${point.classification}</dd><dt>Indeks tekanan</dt><dd>${point.score}/100</dd><dt>Hard coral</dt><dd>${point.hardCoral}%</dd><dt>Dead coral + algae</dt><dd>${point.deadCoral}%</dd><dt>Bleaching</dt><dd>${point.bleaching}%</dd><dt>Rubble</dt><dd>${point.rubble}%</dd><dt>Macroalgae</dt><dd>${point.macroAlgae}%</dd><dt>Penyebab</dt><dd>${point.cause}</dd><dt>Tahun</dt><dd>${point.year || "Tidak tersedia"}</dd><dt>Sumber</dt><dd>${point.source}</dd></dl></div>`);
        marker.on("click", () => setSelected(point));
        marker.addTo(groups.damage);
        featureRefs.current.set(point.id, marker);
      });
    }

    if (activeLayers.restoration) {
      restoration.forEach((point) => {
        const icon = Leaflet.divIcon({ html: `<span class="map-dot restoration-dot"></span>`, className: "map-icon", iconSize: [12, 12], iconAnchor: [6, 6] });
        const marker = Leaflet.marker([point.lat, point.lng], { icon, title: point.name, zIndexOffset: 1000 });
        marker.bindPopup(`<div class="map-popup"><span>TITIK PEMULIHAN KLH</span><b>${point.name}</b><dl><dt>Jenis media</dt><dd>${point.method}</dd><dt>Jumlah media</dt><dd>${point.mediaCount}</dd><dt>Luas penanaman</dt><dd>${numberFormat.format(point.areaM2)} m²</dd><dt>Jumlah bibit</dt><dd>${point.seedlingCount ? numberFormat.format(point.seedlingCount) : "—"}</dd><dt>Jenis bibit</dt><dd>${point.seedType}</dd><dt>Tahun</dt><dd>${point.year}</dd><dt>Catatan</dt><dd>${point.remarks}</dd></dl></div>`);
        marker.on("click", () => setSelected(point));
        marker.addTo(groups.restoration);
        featureRefs.current.set(point.id, marker);
      });
    }

    if (activeLayers.mermaid) {
      mermaid.forEach((point) => {
        const color = bleachingColors[point.bleachingLevel];
        const size = Math.round(10 + Math.min(10, Math.sqrt(point.bleaching) * 1.8));
        const icon = Leaflet.divIcon({ html: `<span class="map-dot mermaid-dot" style="--mermaid-color:${color};--mermaid-size:${size}px"><i></i></span>`, className: "map-icon", iconSize: [size + 6, size + 6], iconAnchor: [(size + 6) / 2, (size + 6) / 2] });
        const marker = Leaflet.marker([point.lat, point.lng], { icon, title: point.name });
        marker.bindPopup(`<div class="map-popup mermaid-popup"><span>OBSERVASI BLEACHING · MERMAID</span><b>${point.name}</b><dl><dt>Tingkat bleaching</dt><dd style="color:${color}">${point.bleachingLevel} · ${point.bleaching}%</dd><dt>Bleached 20–50%</dt><dd>${point.bleaching20to50}%</dd><dt>Bleached 50–80%</dt><dd>${point.bleaching50to80}%</dd><dt>Bleached 80–100%</dt><dd>${point.bleaching80to100}%</dd><dt>Recently dead</dt><dd>${point.recentlyDead}%</dd><dt>Tipe / zona</dt><dd>${point.reefType} · ${point.reefZone}</dd><dt>Pasang / visibilitas</dt><dd>${point.tide} · ${point.visibility}</dd><dt>Tanggal survei</dt><dd>${point.day || "—"}/${point.month || "—"}/${point.year}</dd></dl></div>`);
        marker.on("click", () => setSelected(point));
        marker.addTo(groups.mermaid);
        featureRefs.current.set(point.id, marker);
      });
    }

  }, [activeLayers, damage, datasetMeta.source, mapReady, mermaid, province, reefs, restoration]);

  function toggleLayer(layer: LayerKey) {
    setActiveLayers((current) => ({ ...current, [layer]: !current[layer] }));
  }

  function changeProvince(nextProvince: string) {
    setProvince(nextProvince);
    if (nextProvince === "Semua Provinsi") {
      setSelectedProvinceProfile("");
      mapRef.current?.flyTo([-2.55, 118.2], 4, { duration: 0.7 });
    }
    else {
      focusProvince(nextProvince);
    }
  }

  function resetFilters() {
    setProvince("Semua Provinsi");
    setYear(2026);
    setSearch("");
    setSelectedProvinceProfile("");
    setSelectedRegency("");
    setActiveLayers({ damage: true, restoration: true, reef: true, mermaid: true });
    mapRef.current?.setView([-2.55, 118.2], 4);
  }

  function focusRegency(regency: string) {
    const site = siteIndex.find((item) => sameRegency(item.regency, regency));
    if (!site) return;
    setSelectedProvinceProfile("");
    setSelectedRegency(site.regency);
    setProvince(site.province);
    setActiveLayers((current) => ({ ...current, damage: true, restoration: true, reef: true }));
    mapRef.current?.flyTo([site.lat, site.lng], 7, { duration: 0.75 });
  }

  function focusProvince(provinceName: string) {
    const matchingSites = siteIndex.filter((item) => sameProvince(item.province, provinceName));
    if (!matchingSites.length) return;
    const lat = matchingSites.reduce((sum, item) => sum + item.lat, 0) / matchingSites.length;
    const lng = matchingSites.reduce((sum, item) => sum + item.lng, 0) / matchingSites.length;
    const canonical = canonicalProvince(provinceName);
    setSelectedRegency("");
    setSelectedProvinceProfile(canonical);
    setProvince(canonical);
    setActiveLayers((current) => ({ ...current, damage: true, restoration: true, reef: true }));
    mapRef.current?.flyTo([lat, lng], 6, { duration: 0.75 });
  }

  function handleSearchChange(value: string) {
    setSearch(value);
    const exactProvince = provinces.find((item) => compactName(item) === compactName(value));
    if (exactProvince) {
      focusProvince(exactProvince);
      return;
    }
    const exactRegency = siteIndex.find((item) => adminNameParts(item.regency).core === adminNameParts(value).core && compactName(value).length > 2);
    if (exactRegency) focusRegency(exactRegency.regency);
  }

  function findLocation() {
    const query = search.trim().toLowerCase();
    if (!query) return;
    const provinceMatch = provinces.find((item) => compactName(item) === compactName(query));
    if (provinceMatch) {
      setSearch(provinceMatch);
      focusProvince(provinceMatch);
      return;
    }
    const queryAdmin = adminNameParts(query).core;
    const regencyMatch = siteIndex.find((item) => adminNameParts(item.regency).core.includes(queryAdmin) || `${item.regency} ${item.siteName}`.toLowerCase().includes(query));
    if (regencyMatch) {
      setSearch(regencyMatch.regency);
      focusRegency(regencyMatch.regency);
      return;
    }
    const candidates: MapRecord[] = [...damage, ...restoration, ...mermaid, ...reefs];
    const match = candidates.find((item) => `${item.name} ${item.province} ${item.regency}`.toLowerCase().includes(query));
    if (!match) {
      setToast("Lokasi tidak ditemukan pada data yang sedang tampil");
      window.setTimeout(() => setToast(""), 2200);
      return;
    }
    focusRegency(match.regency);
    setSelected(match);
    if (match.layer === "reef") {
      const polygon = featureRefs.current.get(match.id) as LeafletTypes.Polygon | undefined;
      if (polygon) mapRef.current?.fitBounds(polygon.getBounds(), { padding: [55, 55], maxZoom: 10 });
    } else mapRef.current?.flyTo([match.lat, match.lng], 10, { duration: 0.75 });
    window.setTimeout(() => (featureRefs.current.get(match.id) as LeafletTypes.Marker | LeafletTypes.Polygon | undefined)?.openPopup(), 800);
  }

  function focusPriority(row: PriorityRow) {
    mapRef.current?.flyTo([row.lat, row.lng], 8, { duration: 0.75 });
  }

  function focusHotspot(summary: DamageSummary) {
    mapRef.current?.flyTo([summary.lat, summary.lng], 7, { duration: 0.75 });
    document.querySelector(".map-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function focusRestoration(point: RestorationPoint) {
    setActiveLayers((current) => ({ ...current, restoration: true }));
    setSelected(point);
    mapRef.current?.flyTo([point.lat, point.lng], 10, { duration: 0.75 });
    document.querySelector(".map-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => (featureRefs.current.get(point.id) as LeafletTypes.Marker | undefined)?.openPopup(), 850);
  }

  function focusDamage(point: DamagePoint) {
    setActiveLayers((current) => ({ ...current, damage: true }));
    setSelected(point);
    mapRef.current?.flyTo([point.lat, point.lng], 10, { duration: 0.75 });
    document.querySelector(".map-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => (featureRefs.current.get(point.id) as LeafletTypes.Marker | undefined)?.openPopup(), 850);
  }

  function closeRegionProfile(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    setSelectedRegency("");
    setSelectedProvinceProfile("");
  }

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: "Coral Restoration WebGIS", url: window.location.href });
      else await navigator.clipboard.writeText(window.location.href);
      setToast("Tautan dashboard berhasil disalin");
    } catch { setToast("Tautan belum dapat dibagikan"); }
    window.setTimeout(() => setToast(""), 2200);
  }

  function downloadData() {
    const points: PointRecord[] = [...damagePoints, ...restorationPoints, ...mermaidPoints];
    const rows = points.map((item) => [item.id, layerMeta[item.layer].label, item.name, item.province, item.regency, item.year, item.lat.toFixed(6), item.lng.toFixed(6)]);
    const csv = [["ID", "Layer", "Nama", "Provinsi", "Kabupaten/Kota", "Tahun", "Latitude", "Longitude"], ...rows].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "data-empat-layer-terumbu.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="identity"><div className="logo"><img src={assetUrl("/logo-klh.png")} alt="Logo Kementerian Lingkungan Hidup" /></div><div><h1>PETA TERUMBU KARANG</h1><p>Direktorat Pengendalian dan Pencemaran Kerusakan Wilayah Pesisir dan Laut</p></div></div>
        <div className="header-actions"><span className="dummy-status"><i />{datasetMeta.label}</span><button onClick={downloadData}><Download size={15} />Unduh data</button><button onClick={share}><Share2 size={15} />Bagikan</button></div>
      </header>

      <section className="filterbar">
        <div className="filter-title"><SlidersHorizontal size={15} /><span>Filter tampilan</span></div>
        <label>Provinsi<select value={province} onChange={(event) => changeProvince(event.target.value)}><option>Semua Provinsi</option>{provinces.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>Tahun sampai <b>{year}</b><input type="range" min="2018" max="2026" value={year} onChange={(event) => setYear(Number(event.target.value))} /></label>
        <label className="searchbox"><Search size={15} /><input list="region-options" value={search} onChange={(event) => handleSearchChange(event.target.value)} onKeyDown={(event) => event.key === "Enter" && findLocation()} placeholder="Ketik provinsi, kabupaten/kota, atau lokasi" /><datalist id="region-options">{provinces.map((item) => <option key={`province-${item}`} value={item}>Provinsi</option>)}{regencies.map((item) => <option key={`${item.province}-${item.regency}`} value={item.regency}>{item.siteName} · {item.province}</option>)}</datalist><button onClick={findLocation}>Tampilkan</button></label>
        <button className="reset" onClick={resetFilters}><RefreshCw size={14} />Reset</button>
      </section>

      <section className="main-grid">
        <section className="map-card">
          <div className="map-heading"><div><MapPinned size={17} /><span><b>Peta sebaran empat data</b><small>Pemulihan · kerusakan · MERMAID · habitat terumbu</small></span></div><div className="mini-legend"><span><i className="legend-restoration" />Pemulihan</span><span><i className="legend-damage" />Kerusakan</span><span><i className="legend-mermaid" />MERMAID</span><span><i className="legend-reef" />Terumbu</span></div></div>
          <div className="map-wrap">
            <div ref={mapNode} className="map" aria-label="Peta sebaran individual data terumbu karang Indonesia" />
            <button className="layer-drawer-trigger" onClick={() => setLayerPanelOpen((open) => !open)} aria-expanded={layerPanelOpen} aria-controls="layer-drawer"><Layers3 size={15} /><span>Layer</span><b>{activeLayerCount}/4</b></button>
            <aside id="layer-drawer" className={`layer-drawer ${layerPanelOpen ? "open" : ""}`} aria-hidden={!layerPanelOpen}>
              <div className="layer-drawer-head"><div><Layers3 size={15} /><span><b>Layer peta</b><small>Pilih data yang ditampilkan</small></span></div><button onClick={() => setLayerPanelOpen(false)} aria-label="Tutup panel layer"><X size={15} /></button></div>
              <div className="layer-drawer-list">
                {layerOrder.map((layer) => (
                  <div className={`layer-drawer-row ${layer} ${activeLayers[layer] ? "active" : "inactive"}`} key={layer}>
                    <div className={symbolClass(layer)}><i /></div>
                    <span><b>{layerMeta[layer].label}</b><small>{numberFormat.format(layerCounts[layer])} {layer === "reef" ? "poligon" : "titik"}</small></span>
                    <Toggle active={activeLayers[layer]} onClick={() => toggleLayer(layer)} label={layerMeta[layer].label} />
                  </div>
                ))}
              </div>
            </aside>
            {regencyProfile && <section className="regency-profile" aria-live="polite">
              <div className="regency-profile-head"><div><span>{regencyProfile.scope === "province" ? "PROFIL PROVINSI" : "PROFIL KABUPATEN/KOTA"}</span><h3>{regencyProfile.regency}</h3><p>{regencyProfile.scope === "province" ? regencyProfile.siteName : `${regencyProfile.province} · pusat data ${regencyProfile.siteName}`}</p></div><button type="button" onClick={closeRegionProfile} aria-label="Tutup profil wilayah"><X size={15} /></button></div>
              <div className="regency-kpis">
                <article className="reef-area"><small>LUAS TERUMBU</small><b>{regencyProfile.reefArea ? numberFormat.format(regencyProfile.reefArea) : "—"}</b><span>{regencyProfile.reefArea ? "hektare" : "poligon belum tersedia"}</span></article>
                <article className="reef-type"><small>TIPE DOMINAN</small><b>{regencyProfile.dominantType ?? "Belum terpetakan"}</b><span>{regencyProfile.condition ? `Kondisi ${regencyProfile.condition}` : "perlu pelengkapan data"}</span></article>
                <article className="damage-total"><small>TITIK KERUSAKAN</small><b>{regencyProfile.damageCount}</b><span>{regencyProfile.criticalCount} berstatus kritis</span></article>
                <article className="restoration-total"><small>TITIK PEMULIHAN</small><b>{regencyProfile.restorationCount}</b><span>{regencyProfile.restorationArea} ha intervensi</span></article>
              </div>
              <div className="benthic-profile"><div className="benthic-heading"><span>KOMPOSISI & KONDISI RATA-RATA</span><small>berdasarkan titik aktif</small></div><div><span>Hard coral</span><i><em style={{ width: `${regencyProfile.hardCoral}%`, background: "#31d7c5" }} /></i><b>{regencyProfile.hardCoral}%</b></div><div><span>Dead coral</span><i><em style={{ width: `${regencyProfile.deadCoral}%`, background: "#ff6659" }} /></i><b>{regencyProfile.deadCoral}%</b></div><div><span>Bleaching</span><i><em style={{ width: `${regencyProfile.bleaching}%`, background: "#ff9f43" }} /></i><b>{regencyProfile.bleaching}%</b></div><p>Bleaching MERMAID: <b>{regencyProfile.meanMermaidBleaching || "—"}{regencyProfile.meanMermaidBleaching ? "%" : ""}</b></p></div>
              <div className="regency-insight"><Target size={15} /><span><b>Catatan keputusan</b><small>{regencyProfile.insight}</small></span></div>
            </section>}
            {activeLayers.reef && <div className="polygon-legend"><b>Kelas habitat bentik NTB</b><span><i className="coral" />Coral/Algae</span><span><i className="seagrass" />Seagrass</span><span><i className="rock" />Rock</span><span><i className="rubble" />Rubble</span><span><i className="sand" />Sand</span><span><i className="mats" />Microalgal Mats</span></div>}
            {activeLayers.mermaid && <div className="bleaching-legend"><b>Intensitas bleaching MERMAID</b><span><i style={{ background: bleachingColors["Tidak terdeteksi"] }} />0%</span><span><i style={{ background: bleachingColors.Rendah }} />&gt;0–5%</span><span><i style={{ background: bleachingColors.Sedang }} />5–15%</span><span><i style={{ background: bleachingColors.Tinggi }} />≥15%</span><small>Ukuran titik mengikuti total bleaching</small></div>}
          </div>
        </section>

        <aside className="analysis-panel">
          <section className="signal-card">
            <div className="section-title"><span>SINYAL NASIONAL</span><small>Sesuai filter peta</small></div>
            <div className="signal-grid"><article><b>{criticalCount}</b><span>kerusakan kritis</span></article><article><b>{restoration.length}</b><span>lokasi pemulihan</span></article><article><b>{numberFormat.format(reefs.reduce((sum, item) => sum + item.areaHa, 0))}</b><span>ha habitat</span></article><article><b>{meanMermaidBleaching}%</b><span>rata-rata bleaching MERMAID</span></article></div>
          </section>

          <section className="pie-card">
            <div className="section-title"><span>KLASIFIKASI STATUS TERUMBU</span><small>{damage.length} titik aktif</small></div>
            <div className="pie-content">
              <div className="pie-chart" style={{ background: pieGradient }} aria-label="Diagram klasifikasi status terumbu karang"><div className="pie-center"><b>{damage.length}</b><span>titik</span></div></div>
              <div className="pie-legend">{statusStats.map((item) => <div key={item.label}><i style={{ background: item.color }} /><span>{item.label}</span><b>{item.percent}%</b><small>{item.count}</small></div>)}</div>
            </div>
          </section>

          {selected ? (
            <section className="selected-card">
              <button onClick={() => setSelected(null)} aria-label="Tutup detail"><X size={16} /></button>
              <span className={`selected-layer ${selected.layer}`}>{recordTitle(selected)}</span>
              <h3>{selected.name}</h3><p>{selected.province} · {selected.regency}</p>
              <div className="selected-summary">
                {selected.layer === "damage" && <><span><small>Kondisi</small><b>{selected.classification}</b></span><span><small>Indeks tekanan</small><b>{selected.score}/100</b></span><span><small>Kehilangan</small><b>{selected.coralLoss.toFixed(1)}%</b></span></>}
                {selected.layer === "restoration" && <><span><small>Jenis media</small><b>{selected.method}</b></span><span><small>Luas</small><b>{numberFormat.format(selected.areaM2)} m²</b></span><span><small>Jumlah bibit</small><b>{selected.seedlingCount ? numberFormat.format(selected.seedlingCount) : "—"}</b></span></>}
                {selected.layer === "mermaid" && <><span><small>Bleaching</small><b>{selected.bleaching}%</b></span><span><small>Recently dead</small><b>{selected.recentlyDead}%</b></span><span><small>Intensitas</small><b>{selected.bleachingLevel}</b></span></>}
                {selected.layer === "reef" && <><span><small>Tipe</small><b>{selected.reefType}</b></span><span><small>Luas</small><b>{numberFormat.format(selected.areaHa)} ha</b></span><span><small>Kondisi</small><b>{selected.condition}</b></span></>}
              </div>
            </section>
          ) : (
            <section className="selected-empty"><LocateFixed size={19} /><div><b>Klik titik atau poligon</b><span>Detail atribut akan muncul di sini tanpa menutupi peta.</span></div></section>
          )}

          <section className="ranking-card">
            <div className="section-title"><span>PRIORITAS INTERVENSI</span><small>Hasil komparasi 4 data</small></div>
            <div className="ranking-list">{priorityRows.map((row, index) => <button key={row.name} onClick={() => focusPriority(row)}><em>{index + 1}</em><span><b>{row.name}</b><small>{row.action}</small></span><strong>{row.score}</strong><ChevronRight size={15} /></button>)}</div>
          </section>
        </aside>
      </section>

      {topProvince && topRegency && <section className="damage-hotspots">
        <div className="hotspot-title"><div><AlertTriangle size={19} /><span><small>ANALISIS KERUSAKAN</small><h2>Wilayah dengan kerusakan terbanyak</h2><p>Jumlah titik dan rata-rata kondisi bentik sesuai filter yang sedang aktif.</p></span></div><em>{datasetMeta.badge}</em></div>
        <HotspotBox province={topProvince} regency={topRegency} onProvinceFocus={() => focusHotspot(topProvince)} onRegencyFocus={() => focusHotspot(topRegency)} />
      </section>}

      <section className="comparison-card data-table-card">
        <div className="comparison-heading table-heading">
          <div><Database size={17} /><span><b>{tableMode === "restoration" ? "Daftar lokasi pemulihan" : "Daftar titik kerusakan"}</b><small>{tableMode === "restoration" ? "Titik kegiatan pemulihan sesuai filter peta." : "Titik kondisi dan kerusakan terumbu sesuai filter peta."}</small></span></div>
          <div className="table-controls" role="group" aria-label="Pilih data tabel">
            <button type="button" className={tableMode === "restoration" ? "active restoration" : ""} onClick={() => setTableMode("restoration")} aria-pressed={tableMode === "restoration"}>Pemulihan <b>{restoration.length}</b></button>
            <button type="button" className={tableMode === "damage" ? "active damage" : ""} onClick={() => setTableMode("damage")} aria-pressed={tableMode === "damage"}>Kerusakan <b>{damage.length}</b></button>
          </div>
        </div>
        {tableMode === "restoration" ? <>
          <div className="table-scroll"><table className="data-table restoration-table"><thead><tr><th>ID</th><th>Nama lokasi</th><th>Provinsi</th><th>Kabupaten/Kota</th><th>Tahun</th><th>Jenis media</th><th>Luas penanaman</th><th>Jumlah media</th><th>Jumlah bibit</th><th>Aksi</th></tr></thead><tbody>{restorationRows.map((point) => <tr key={point.id}><td><span className="row-id">{point.id}</span></td><td><b className="location-name">{point.name}</b></td><td>{point.province}</td><td>{point.regency}</td><td>{point.year}</td><td>{point.method}</td><td>{numberFormat.format(point.areaM2)} m²</td><td>{point.mediaCount}</td><td><b className="survival-value">{point.seedlingCount ? numberFormat.format(point.seedlingCount) : "—"}</b></td><td><button className="table-action" onClick={() => focusRestoration(point)}><LocateFixed size={12} />Lihat peta</button></td></tr>)}</tbody></table></div>
          <div className="table-note">Menampilkan {restorationRows.length} dari {restoration.length} lokasi pemulihan pada data aktif.</div>
        </> : <>
          <div className="table-scroll"><table className="data-table damage-data-table"><thead><tr><th>ID</th><th>Nama lokasi</th><th>Provinsi</th><th>Kabupaten/Kota</th><th>Kondisi</th><th>Indeks tekanan</th><th>Hard coral</th><th>Dead coral + algae</th><th>Bleaching</th><th>Aksi</th></tr></thead><tbody>{damageTableRows.map((point) => <tr key={point.id}><td><span className="row-id">{point.id}</span></td><td><b className="location-name">{point.name}</b></td><td>{point.province}</td><td>{point.regency}</td><td><span className="damage-condition" style={{ color: severityColors[point.severity] }}>{point.classification}</span></td><td><b className="damage-score">{point.score}/100</b></td><td>{point.hardCoral.toFixed(1)}%</td><td>{point.deadCoral.toFixed(1)}%</td><td>{point.bleaching.toFixed(1)}%</td><td><button className="table-action damage-action" onClick={() => focusDamage(point)}><LocateFixed size={12} />Lihat peta</button></td></tr>)}</tbody></table></div>
          <div className="table-note">Menampilkan {damageTableRows.length} dari {damage.length} titik kerusakan pada data aktif.</div>
        </>}
      </section>

      <footer><span>WebGIS empat data terumbu karang · {datasetMeta.note}</span><span><CheckCircle2 size={13} />Data kerusakan, pemulihan, habitat NTB, dan bleaching MERMAID terintegrasi</span></footer>
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
