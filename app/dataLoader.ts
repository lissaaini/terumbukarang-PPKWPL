export type CsvRow = Record<string, string>;

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function assetUrl(path: string) {
  if (!path || /^(?:https?:)?\/\//i.test(path) || path.startsWith("data:")) return path;
  if (!basePath) return path;
  if (path === basePath || path.startsWith(`${basePath}/`)) return path;
  return `${basePath}${path.startsWith("/") ? path : `/${path}`}`;
}

function detectDelimiter(text: string) {
  const header = text.split(/\r?\n/, 1)[0] ?? "";
  const commas = (header.match(/,/g) ?? []).length;
  const semicolons = (header.match(/;/g) ?? []).length;
  return semicolons > commas ? ";" : ",";
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  const delimiter = detectDelimiter(text);

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const next = text[index + 1];
    if (character === '"' && quoted && next === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') quoted = !quoted;
    else if (character === delimiter && !quoted) {
      row.push(value.trim());
      value = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && next === "\n") index += 1;
      row.push(value.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      value = "";
    } else value += character;
  }
  row.push(value.trim());
  if (row.some((cell) => cell !== "")) rows.push(row);
  return rows;
}

function normalized(value: string) {
  return value.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

export async function loadCsv(path: string): Promise<CsvRow[]> {
  const response = await fetch(assetUrl(path), { cache: "no-store" });
  if (!response.ok) throw new Error(`Tidak dapat membaca ${path}`);
  const matrix = parseCsv(await response.text());
  const headers = (matrix.shift() ?? []).map(normalized);
  return matrix.map((cells) => Object.fromEntries(
    headers.flatMap((header, index) => header ? [[header, cells[index] ?? ""]] : []),
  ));
}

export function field(row: CsvRow, aliases: string[], fallback = "") {
  for (const alias of aliases) {
    const value = row[normalized(alias)];
    if (value !== undefined && value !== "") return value;
  }
  return fallback;
}

export function numericField(row: CsvRow, aliases: string[], fallback = 0) {
  const raw = field(row, aliases);
  if (!raw) return fallback;
  const clean = raw.replace(/%/g, "").replace(/\s/g, "");
  const normalizedNumber = clean.includes(",") && !clean.includes(".") ? clean.replace(",", ".") : clean;
  const value = Number(normalizedNumber);
  return Number.isFinite(value) ? value : fallback;
}

export type GeoJsonFeature = {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
};

export async function loadGeoJson(path: string): Promise<GeoJsonFeature[]> {
  const response = await fetch(assetUrl(path), { cache: "no-store" });
  if (!response.ok) throw new Error(`Tidak dapat membaca ${path}`);
  let data: { type?: string; features?: GeoJsonFeature[] };
  if (path.toLowerCase().endsWith(".gz")) {
    if (!response.body || typeof DecompressionStream === "undefined") throw new Error("Browser belum mendukung pembacaan GeoJSON terkompresi");
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    data = await new Response(stream).json() as { type?: string; features?: GeoJsonFeature[] };
  } else data = await response.json() as { type?: string; features?: GeoJsonFeature[] };
  if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) throw new Error(`${path} bukan FeatureCollection GeoJSON`);
  return data.features.filter((feature) => feature.geometry?.type === "Polygon" || feature.geometry?.type === "MultiPolygon");
}
