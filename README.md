# Coral Restoration WebGIS

WebGIS empat layer untuk memvisualisasikan titik kerusakan, titik pemulihan, observasi MERMAID, dan poligon terumbu karang. Tampilan dashboard dipisahkan dari data sehingga isi data dapat diganti tanpa mengubah komponen visual.

## Mengganti data

Ganti isi empat file berikut dengan data milikmu. Nama file dan header kolom dipertahankan.

```text
public/data/
├── damage-points.csv
├── restoration-points.csv
├── mermaid-points.csv
├── coral-reefs.geojson
└── dataset.json
```

Contoh satu baris yang siap diisi tersedia di folder `templates/`.

### 1. Titik kerusakan

File: `public/data/damage-points.csv`

| Kolom | Isi |
|---|---|
| `id` | ID unik titik |
| `name` | Nama lokasi |
| `province` | Provinsi |
| `regency` | Kabupaten/kota |
| `year` | Tahun data |
| `latitude`, `longitude` | Koordinat desimal EPSG:4326 |
| `severity` | Ringan, Sedang, Berat, atau Kritis |
| `score` | Skor kerusakan 0–100 |
| `coralLoss` | Persentase kehilangan karang |
| `hardCoral`, `deadCoral`, `bleaching` | Persentase kondisi bentik |
| `rubble`, `macroAlgae` | Persentase rubble dan makroalga |
| `cause`, `source` | Penyebab dan sumber data |

Loader juga mengenali beberapa nama kolom umum seperti `OBJECTID`, `FID`, `Nama`, `Provinsi`, `Daerah`, `Latitude`, `Longitude`, `HC`, `DC/DC_B`, `R`, dan `FS/MA`.

### 2. Titik pemulihan

File: `public/data/restoration-points.csv`

| Kolom | Isi |
|---|---|
| `id`, `name` | ID dan nama lokasi |
| `province`, `regency` | Provinsi dan kabupaten/kota |
| `year` | Tahun pemulihan |
| `latitude`, `longitude` | Koordinat desimal EPSG:4326 |
| `method` | Metode pemulihan; boleh `—` jika belum tersedia |
| `areaHa` | Luas intervensi dalam hektare |
| `survival` | Survival rate dalam persen |
| `status` | Berjalan, Monitoring, Selesai, atau status milik instansi |

### 3. MERMAID Explore

File: `public/data/mermaid-points.csv`

Kolom utamanya: `id`, `name`, `province`, `regency`, `year`, `latitude`, `longitude`, `coralCover`, `fishBiomass`, `bleaching`, dan `protocol`.

Jika layer MERMAID belum digunakan, file tetap harus berisi baris header. Datanya boleh dikosongkan.

### 4. Poligon terumbu

File: `public/data/coral-reefs.geojson`

Gunakan GeoJSON `FeatureCollection` dengan geometri `Polygon` atau `MultiPolygon` dalam EPSG:4326. Properti yang dibaca:

```json
{
  "id": "TRB-001",
  "name": "Nama area terumbu",
  "province": "Provinsi",
  "regency": "Kabupaten/Kota",
  "areaHa": 1250.5,
  "reefType": "Terumbu Tepi",
  "condition": "Baik",
  "protection": 70
}
```

`areaHa` sebaiknya dihitung di QGIS menggunakan proyeksi yang sesuai atau equal-area. Jika kolom ini kosong, aplikasi membuat estimasi geodesik otomatis, tetapi hasilnya sebaiknya tidak dipakai sebagai angka resmi.

Untuk poligon nasional yang sangat besar, jangan menyimpan file lebih dari batas GitHub. Simpan GeoJSON pada object storage dan masukkan URL-nya ke `files.reefs` di `dataset.json`. Untuk performa produksi, dataset yang sangat besar sebaiknya dikonversi menjadi vector tiles/PMTiles.

### 5. Mengubah label sumber data

Edit `public/data/dataset.json`:

```json
{
  "label": "Data resmi",
  "badge": "DATA AKTIF",
  "source": "Kementerian Lingkungan Hidup",
  "note": "menggunakan data terumbu karang yang diperbarui oleh instansi",
  "files": {
    "damage": "/data/damage-points.csv",
    "restoration": "/data/restoration-points.csv",
    "mermaid": "/data/mermaid-points.csv",
    "reefs": "/data/coral-reefs.geojson"
  }
}
```

Nilai pada `files` juga boleh berupa URL HTTPS ke file yang disimpan di luar GitHub, selama server sumber mengizinkan akses CORS.

## Mengolah data dari Excel atau QGIS

1. Pastikan nama kabupaten/kota konsisten pada seluruh layer.
2. Simpan titik dari Excel sebagai CSV UTF-8 dengan pemisah koma.
3. Gunakan titik desimal dan koordinat geografis WGS 84/EPSG:4326.
4. Dari QGIS, ekspor poligon dengan **Save Features As → GeoJSON → CRS EPSG:4326**.
5. Salin hasilnya ke `public/data/`, lalu jalankan dashboard.

## Menjalankan di komputer

Prasyarat: Node.js 22 atau lebih baru.

```bash
npm install
npm run dev
```

Untuk memeriksa versi produksi:

```bash
npm run build
```

## Hosting dengan GitHub Pages

1. Buat repository publik, misalnya `coral-restoration-dashboard`.
2. Unggah seluruh isi folder ini ke branch `main`.
3. Buka **Settings → Pages → Build and deployment**.
4. Pada **Source**, pilih **GitHub Actions**.
5. Workflow `Deploy GitHub Pages` akan membangun dan menerbitkan dashboard otomatis.

URL hasil publikasi berbentuk `https://NAMA-AKUN.github.io/NAMA-REPOSITORY/`.
Setiap perubahan yang di-push ke branch `main` akan memicu publikasi ulang.

> Catatan: repository harus publik untuk GitHub Pages gratis pada akun GitHub Free.

Kode tampilan berada di `app/`. Jika hanya mengganti data, tidak perlu mengedit folder tersebut.
