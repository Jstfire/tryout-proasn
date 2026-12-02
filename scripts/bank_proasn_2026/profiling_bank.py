"""Generators for Tripatha Karier (48-48-60-12 = 168 x 5 = 840 items) and Talent DNA (45x2 = 90 x 5 = 450 items)."""

from __future__ import annotations

import random
from typing import Any

from . import assert_clean_content, clean_text, norm_key

# Clean cross-agency Holland RIASEC statements (7 distinct prompts per dimension per subtest)
AKTIVITAS_TEMPLATES: dict[str, list[str]] = {
    "R": [
        "Memeriksa kesiapan perangkat keras lapangan dan instrumen teknis sebelum tim bertugas",
        "Melakukan peninjauan fisik kondisi bangunan atau sarana prasarana layanan publik di lapangan",
        "Merakit, merawat, dan menguji kestabilan jaringan kabel maupun perangkat keras kantor",
        "Mengoperasikan peralatan teknis pengukuran lapangan sesuai prosedur keselamatan kerja",
        "Menangani perbaikan gangguan ringan perangkat komputer, printer, atau pemindai dokumen",
        "Menyusun tata letak fisik peralatan posko operasional agar siap digunakan dalam kondisi darurat",
        "Melakukan verifikasi fisik kelengkapan aset barang milik daerah secara langsung di ruangan",
        "Memasang dan mengkalibrasi perangkat audio-visual atau sensor pemantau lingkungan di pos lapangan",
    ],
    "I": [
        "Menelusuri anomali angka pada laporan kinerja instansi hingga menemukan akar penyebabnya",
        "Mengkaji literatur regulasi dan penelitian ilmiah sebelum merancang kebijakan publik",
        "Melakukan analisis keterkaitan antar-indikator program untuk mengevaluasi efektivitas anggaran",
        "Menguji beberapa metode pemodelan analisis data guna menemukan pola tren jangka panjang",
        "Menulis makalah kajian analitis berbasis bukti empiris bagi pimpinan pengambil keputusan",
        "Melakukan audit silang konsistensi data antar-sistem informasi untuk mendeteksi kejanggalan",
        "Mempelajari algoritma dan teknik analisis baru untuk memproses dataset layanan berskala besar",
        "Memvalidasi keakuratan rumus perhitungan indikator capaian program pada sistem pelaporan digital",
    ],
    "A": [
        "Merancang tata letak laporan publikasi instansi agar informatif, modern, dan enak dibaca",
        "Mendesain antarmuka visual dashboard interaktif dengan komposisi warna serta tipografi harmonis",
        "Membuat infografis dan materi visual edukasi agar peraturan mudah dipahami masyarakat",
        "Menulis narasi komunikasi publik yang kreatif dan menggugah kesadaran warga",
        "Mengembangkan konsep visual kampanye layanan publik yang segar serta inklusif",
        "Menata ulang komposisi presentasi eksekutif pimpinan agar ringkas, bersih, dan persuasif",
        "Bereksperimen dengan format penyampaian visual maupun audio baru untuk sosialisasi program",
        "Menyusun ilustrasi alur layanan publik bergaya ramah pembaca agar mudah diikuti pemohon awam",
    ],
    "S": [
        "Mendampingi rekan kerja baru beradaptasi dengan budaya organisasi dan alur kerja tim",
        "Menjadi fasilitator diskusi atau narasumber pembinaan peningkatan kapasitas mitra daerah",
        "Melayani konsultasi masyarakat di meja layanan terpadu secara sabar dan empatik",
        "Membimbing peserta pelatihan memahami materi teknis melalui praktik interaktif",
        "Menjadi penengah yang membantu menyelesaikan perbedaan pendapat di dalam tim kerja",
        "Memberikan umpan balik suportif dan pembinaan karier kepada staf yunior di unit",
        "Mengorganisasi kegiatan bakti sosial dan keterlibatan komunitas warga sekitar kantor",
        "Memfasilitasi kelas berbagi pengetahuan antarpegawai lintas angkatan agar kesenjangan keahlian mengecil",
    ],
    "E": [
        "Mempresentasikan nilai strategis inovasi unit untuk meyakinkan dukungan pimpinan daerah",
        "Mengoordinasikan beberapa tim lintas bidang guna mencapai target program prioritas tepat waktu",
        "Memimpin negosiasi kesepakatan kerja sama lintas kementerian, pemda, atau mitra eksternal",
        "Menginisiasi gugus tugas baru ketika organisasi menghadapi tantangan kebijakan mendadak",
        "Menggerakkan dan memotivasi anggota tim meraih pencapaian kinerja melampaui ekspektasi",
        "Mengelola pembagian peran serta alokasi sumber daya tim dalam proyek berskala besar",
        "Mengadvokasi usulan pembaruan kebijakan dengan argumen terstruktur kepada pemangku kepentingan",
        "Mengorkestrasi peluncuran program percontohan baru mulai dari penyelarasan mitra hingga target awal",
    ],
    "C": [
        "Menyusun dokumen pertanggungjawaban keuangan dan kontrak kegiatan sesuai aturan secara tertib",
        "Memastikan seluruh daftar periksa prosedur operasional standar (SOP) dipatuhi tim sebelum rilis",
        "Mengelola pengarsipan digital, penomoran naskah dinas, dan indeks dokumen secara sistematis",
        "Memverifikasi kelengkapan berkas administrasi kepegawaian maupun layanan dengan teliti",
        "Menyusun jadwal kerja rinci lengkap dengan indikator capaian dan pengingat tenggat",
        "Menjaga keteraturan pencatatan inventaris aset negara dan mutasi perlengkapan unit",
        "Memeriksa kesesuaian format tabel, ejaan, dan aturan tata naskah pada dokumen resmi",
        "Melakukan rekonsiliasi berkala buku kendali dokumen masuk-keluar agar tidak ada berkas tertinggal",
    ],
}

KETERAMPILAN_TEMPLATES: dict[str, list[str]] = {
    "R": [
        "Mengidentifikasi cepat kerusakan fisik perangkat jaringan, printer, atau proyektor ruang rapat",
        "Mengoperasikan alat ukur teknis maupun perangkat GPS lapangan dengan presisi tinggi",
        "Melakukan instalasi ulang dan konfigurasi dasar perangkat keras komputer kerja secara mandiri",
        "Membaca peta denah teknis bangunan atau sketsa lokasi fasilitas umum secara akurat",
        "Menjaga keteraturan pemeliharaan rutin alat operasional lapangan agar selalu siap pakai",
        "Menyelesaikan kendala teknis konektivitas jaringan kabel dan perangkat portabel di lokasi tugas",
        "Melaksanakan inspeksi fisik kelayakan sarana keselamatan gedung perkantoran",
        "Merangkai kabel daya cadangan dan mengatur koneksi perangkat presentasi tanpa bergantung teknisi",
    ],
    "I": [
        "Memecah masalah kebijakan yang rumit menjadi komponen variabel analisis yang terstruktur",
        "Mengolah data besar memakai rumus spreadsheet tingkat lanjut atau skrip kueri analitis",
        "Menilai kekuatan serta kelemahan metodologi suatu kajian evaluasi kebijakan pemerintah",
        "Mendeteksi ketidakkonsistenan logika argumen maupun kekeliruan angka dalam draf laporan",
        "Merumuskan hipotesis penyebab turunnya capaian layanan dan membuktikannya dengan data",
        "Menyintesis puluhan halaman naskah akademik menjadi ringkasan berbasis bukti objektif",
        "Memahami alur logika sistem informasi dan kebutuhan basis data antar-unit kerja",
        "Menghitung proyeksi tren pertumbuhan beban layanan berdasarkan data historis beberapa tahun",
    ],
    "A": [
        "Menyusun hierarki visual dokumen atau slide sehingga pesan utama langsung terlihat dalam 5 detik",
        "Mengolah bahasa hukum birokrasi kaku menjadi kalimat informasi publik yang mengalir alami",
        "Menggunakan alat desain grafis untuk menghasilkan poster layanan atau infografis bermutu",
        "Merancang struktur alur pengalaman pengguna (UX) formulir layanan agar mudah dipahami warga",
        "Menghasilkan ide penyampaian materi sosialisasi yang orisinal dan tidak membosankan",
        "Memadukan warna, ruang kosong, dan elemen grafis secara proporsional tanpa berlebihan",
        "Menulis naskah video edukasi pendek dengan pembukaan yang langsung memikat audiens",
        "Mengubah tabel angka laporan yang padat menjadi visualisasi cerita yang gampang dicerna",
    ],
    "S": [
        "Menangkap isyarat emosi dan kekhawatiran warga yang sedang mengadu di ruang layanan",
        "Menjelaskan prosedur teknis rumit secara sabar dan mudah dicerna peserta awam",
        "Memfasilitasi pertemuan kelompok yang beragam latar agar semua suara terdengar setara",
        "Membangun keakraban tim lintas generasi serta menciptakan iklim kerja saling percaya",
        "Meredakan ketegangan konflik antarpihak dengan komunikasi empatik yang menenangkan",
        "Memberikan kritik perbaikan kepada rekan dengan cara membangun tanpa menjatuhkan semangat",
        "Membimbing pegawai baru hingga mampu bekerja mandiri dengan percaya diri",
        "Menyusun program pelatihan interaktif yang mendorong partisipasi aktif seluruh peserta",
    ],
    "E": [
        "Meyakinkan pihak lain agar mendukung perubahan alur kerja melalui argumen manfaat konkret",
        "Menetapkan keputusan tegas saat menghadapi keterbatasan informasi di situasi mendesak",
        "Mengatur strategi koordinasi pembagian tugas lintas tim agar tenggat besar terpenuhi",
        "Memimpin rapat koordinasi berisiko tinggi agar tetap fokus menghasilkan kesepakatan aksi",
        "Melihat peluang strategis kemitraan lintas instansi untuk memperluas dampak program",
        "Menjaga ketenangan kendali diri serta mengarahkan tim saat terjadi krisis operasional",
        "Bernegosiasi mencapai titik tengah yang saling menguntungkan antara dua bidang berbeda",
        "Membangun koalisi dukungan antarpimpinan unit guna mempercepat adopsi kebijakan baru",
    ],
    "C": [
        "Menemukan kesalahan ketik, selisih angka sen, atau lampiran kurang di berkas tebal secara cepat",
        "Menyusun anggaran biaya kegiatan dan realisasi serapan keuangan dengan rapi sesuai regulasi",
        "Merancang sistem pengindeksan arsip digital sehingga dokumen ditemukan dalam hitungan detik",
        "Mengikuti tahapan prosedur hukum administrasi secara disiplin tanpa melewatkan detail syarat",
        "Menjaga konsistensi pengisian daftar periksa mutu kerja di tengah jadwal kerja padat",
        "Menyelaraskan tata letak tabel, nomor surat, dan penanggalan sesuai pedoman tata naskah",
        "Memantau kelengkapan bukti dukung capaian kinerja seluruh anggota tim secara tertib",
        "Mengaudit kecocokan bukti transaksi kas dengan dokumen kontrak pengadaan tanpa kekeliruan",
    ],
}

PEKERJAAN_TEMPLATES: dict[str, list[str]] = {
    "R": [
        "Penanggung jawab kesiapan teknis peralatan dan infrastruktur ruang pelayanan publik",
        "Koordinator verifikasi kondisi fisik aset gedung, kendaraan dinas, dan sarana kerja",
        "Pengelola pemeliharaan jaringan lokal, perangkat keras, dan dukungan teknis lapangan",
        "Petugas survei teknis pemetaan fisik wilayah dan pengecekan fasilitas umum daerah",
        "Pelaksana operasi logistik pengadaan barang dan uji kelayakan teknis perlengkapan kantor",
        "Teknisi pendukung kesiapan perangkat audio-visual serta sistem ruang kendali pimpinan",
        "Pengawas keselamatan kerja fisik dan kesiapsiagaan sarana tanggap darurat gedung",
        "Pengelola bengkel kalibrasi atau pemeliharaan rutin instrumen operasional lapangan instansi",
        "Pelaksana teknis pemasangan jaringan komunikasi darurat saat peninjauan wilayah terpencil",
        "Pemeriksa kelaikan fisik bangunan layanan publik terhadap standar aksesibilitas ramah disabilitas",
    ],
    "I": [
        "Analis kebijakan berbasis riset dan kajian dampak program pembangunan daerah",
        "Analis pengolahan dataset terintegrasi untuk perumusan indikator kinerja instansi",
        "Auditor internal yang menelusuri akar penyebab penyimpangan proses maupun anggaran",
        "Perancang metodologi evaluasi mutu layanan serta survei kepuasan masyarakat",
        "Peneliti terapan yang menguji efektivitas solusi teknologi tata kelola baru",
        "Penyusun naskah akademik dan ringkasan kajian strategis (policy brief) pimpinan",
        "Evaluator sistem informasi untuk menjamin akurasi dan keandalan keluaran data",
        "Analis intelijen data perencanaan pembangunan guna mendeteksi risiko ketimpangan antarwilayah",
        "Perancang model simulasi dampak regulasi fiskal terhadap efisiensi belanja pemerintah",
        "Pengkaji standar kualitas tata kelola data sektoral lintas instansi pemerintah",
    ],
    "A": [
        "Perancang komunikasi visual, publikasi digital, dan identitas layanan masyarakat",
        "Pengembang pengalaman pengguna (UX) untuk penyederhanaan portal layanan warga",
        "Penulis kreatif konten edukasi literasi kebijakan publik di kanal resmi instansi",
        "Kurator desain presentasi eksekutif dan materi pameran inovasi reformasi birokrasi",
        "Produser media edukasi audio-video dan infografis interaktif program pemerintah",
        "Perancang tata letak laporan tahunan serta buku panduan layanan ramah disabilitas",
        "Inovator konsep kampanye perubahan budaya kerja yang segar di lingkungan aparatur",
        "Desainer sistem komponen antarmuka portal layanan terpadu yang mudah dibaca warga",
        "Editor naskah populer yang menerjemahkan hasil riset kebijakan ke bahasa masyarakat luas",
        "Pengarah kreatif pameran kinerja layanan publik dan materi visual informasi kantor",
    ],
    "S": [
        "Pembina pegawai baru, mentor orientasi CPNS, dan fasilitator pembelajaran tim",
        "Koordinator layanan pengaduan masyarakat serta pendamping kelompok rentan",
        "Widyaiswara atau narasumber bimbingan teknis bagi aparatur daerah dan desa",
        "Konselor pendamping pengembangan potensi dan kesejahteraan mental pegawai",
        "Mediator hubungan masyarakat yang menjembatani dialog pemerintah dan warga",
        "Pengelola program kemitraan komunitas sosial serta relawan pelayanan daerah",
        "Fasilitator penggerak budaya kerja inklusif, empatik, dan kolaboratif antarunit",
        "Koordinator program magang mahasiswa dan pengenalan dunia kerja pemerintahan",
        "Pendamping layanan konsultasi tatap muka bagi masyarakat pengguna layanan khusus",
        "Penggerak forum dialog peningkatan kepedulian sosial dan kesehatan kerja pegawai",
    ],
    "E": [
        "Ketua tim proyek transformasi layanan lintas unit atau gugus tugas strategis instansi",
        "Koordinator kerja sama antarinstansi serta pengelola relasi pemangku kepentingan utama",
        "Pemimpin operasional unit kerja yang mengambil keputusan cepat dan mengarahkan tim",
        "Juru bicara atau negosiator kesepakatan program pembangunan bersama mitra daerah",
        "Penggerak inisiatif reformasi birokrasi dan perubahan proses bisnis organisasi",
        "Manajer program prioritas yang bertanggung jawab atas pencapaian target tinggi",
        "Pembina kader kepemimpinan muda serta pendelegasi proyek tantangan baru",
        "Koordinator percepatan serapan anggaran dan pencapaian target kinerja strategis unit",
        "Penghubung kemitraan strategis pemerintah daerah dengan sektor usaha dan akademisi",
        "Ketua komite evaluasi program inovasi yang menentukan skalabilitas proyek percontohan",
    ],
    "C": [
        "Pengelola administrasi tata kelola dokumen hukum, perizinan, dan arsip digital resmi",
        "Verifikator kepatuhan dokumen pertanggungjawaban keuangan dan pengadaan barang/jasa",
        "Penyusun standar operasional prosedur (SOP) dan instrumen pengendalian mutu kerja",
        "Auditor kelengkapan administrasi kepegawaian, presensi, dan dokumen penunjang karier",
        "Pengelola sistem inventarisasi barang milik negara serta rekapitulasi berkala",
        "Koordinator sekretariat penjadwalan rapat, notulensi baku, dan disposisi surat",
        "Pengendali kepatuhan jadwal pelaporan kinerja berjenjang tepat waktu tanpa cacat format",
        "Administrator basis data mutasi kepegawaian yang memastikan keabsahan SK serta arsip",
        "Pemeriksa kesesuaian format anggaran kerja dan kode rekening belanja sebelum pengesahan",
        "Pengelola kepatuhan mutu arsip akreditasi dan dokumentasi audit eksternal instansi",
    ],
}

KARAKTER_TEMPLATES: dict[str, list[str]] = {
    "R": [
        "Saya lebih puas menyelesaikan persoalan kerja secara konkret dengan alat nyata daripada berdiskusi panjang di atas kertas",
        "Saya merasa nyaman bekerja di luar ruangan atau ruang peralatan teknis dibandingkan duduk sepanjang hari menyusun teori abstrak",
        "Saya cenderung berpikir praktis berbasis apa yang langsung terlihat dan dapat diuji fungsinya saat itu juga",
        "Saya sigap turun tangan memperbaiki langsung gangguan fisik atau teknis di sekitar tanpa menunggu lama",
        "Saya menyukai target kerja yang hasilnya terwujud nyata dan terukur langsung secara fisik",
        "Saya tenang dan terampil menata komponen perangkat kerja hingga berjalan mulus di lapangan",
        "Saya lebih memilih pembelajaran lewat praktik mencoba langsung (hands-on) ketimbang ceramah konseptual",
        "Saya memiliki kepekaan teknis memahami cara kerja mesin atau perangkat fisik dengan cepat",
        "Saya tangguh menjalankan tugas operasional lapangan meski di tengah kondisi fasilitas terbatas",
        "Saya lebih menghargai solusi teknis praktis yang langsung menyelesaikan hambatan di tempat",
    ],
    "I": [
        "Saya selalu terdorong mempertanyakan alasan logis di balik suatu aturan atau tren angka sebelum menerimanya",
        "Saya betah mendalami satu persoalan kompleks secara tekun seorang diri sampai menemukan penjelasan berbasis bukti",
        "Saya gemar mengamati pola tersembunyi pada data dan menguji berbagai kemungkinan hipotesis alternatif",
        "Saya mengutamakan ketelitian analisis objektif dan bukti empiris di atas perkiraan naluri semata",
        "Saya menikmati aktivitas membaca kajian mendalam untuk memperluas pemahaman konseptual di bidang tugas",
        "Saya kritis mendeteksi celah ketidaksesuaian antar-angka atau argumen dalam suatu naskah kerja",
        "Saya lebih bersemangat memecahkan teka-teki konseptual daripada menjalankan seremoni acara rutin",
        "Saya selalu mengecek sumber primer dan metodologi suatu kesimpulan sebelum menyetujuinya",
        "Saya merasa tertantang merumuskan kerangka berpikir baru atas masalah yang belum pernah terselesaikan",
        "Saya nyaman mengolah informasi rumit hingga menemukan struktur hubungan sebab-akibatnya",
    ],
    "A": [
        "Saya spontan melihat cara penyajian yang lebih indah, sederhana, atau orisinal ketika membaca dokumen kerja kaku",
        "Saya merasa berenergi ketika diberi kebebasan merancang pendekatan komunikasi kreatif di luar templat standar",
        "Saya sangat peka terhadap keselarasan visual, nada bahasa, dan kenyamanan rasa pembaca maupun pengguna layanan",
        "Saya sering memunculkan gagasan segar non-konvensional untuk membuat tugas rutin kantor menjadi lebih menarik",
        "Saya cepat merasa jenuh dengan tugas yang sepenuhnya kaku berulang tanpa ruang kreasi bentuk atau ide",
        "Saya mampu menuangkan konsep birokrasi yang rumit menjadi cerita atau gambaran visual yang menyentuh publik",
        "Saya menghargai keaslian ekspresi dan inovasi desain sebagai cara efektif menggerakkan perubahan",
        "Saya gemar menyusun ulang tampilan informasi agar terasa intuitif, ringan, dan memikat mata",
        "Saya mudah menemukan sudut pandang penyampaian segar saat menyusun sosialisasi kebijakan",
        "Saya senang mengeksplorasi format presentasi baru agar pesan penting tidak tenggelam dalam teks panjang",
    ],
    "S": [
        "Saya memperoleh kepuasan batin terbesar ketika melihat rekan tim atau warga yang saya bantu berhasil memecahkan kesulitannya",
        "Saya peka merasakan suasana hati orang lain di ruangan sehingga mudah mencairkan kecanggungan komunikasi",
        "Saya suka bekerja dalam kebersamaan tim yang hangat dan saling menguatkan dibanding persaingan individu ketat",
        "Saya sabar mendengarkan sudut pandang pihak berbeda dan aktif mencari titik temu yang adil bagi semua",
        "Saya senang meluangkan waktu membimbing orang lain bertumbuh agar turut menguasai keahlian baru",
        "Saya secara alami menempatkan kepentingan kemanusiaan serta harmoni relasi kerja sebagai prioritas penting",
        "Saya terbuka berdialog dengan masyarakat dari berbagai latar belakang tanpa sikap menghakimi",
        "Saya cepat tanggap menawarkan dukungan moral maupun teknis ketika melihat kolega kewalahan",
        "Saya percaya keberhasilan organisasi sangat ditentukan oleh iklim kerja yang saling menghormati",
        "Saya merasa berenergi setelah berinteraksi melayani kebutuhan masyarakat atau mendampingi tim",
    ],
    "E": [
        "Saya berani tampil ke depan mengambil alih kendali koordinasi saat tim dihadapkan pada situasi tidak pasti",
        "Saya menikmati tantangan meyakinkan pimpinan atau mitra eksternal melalui argumen strategis yang kuat",
        "Saya berorientasi pada target berdampak besar dan senang menggerakkan orang lain mencapai sasaran bersama",
        "Saya cepat melihat peluang inovasi tata kelola dan siap memperjuangkannya melewati hambatan awal",
        "Saya percaya diri memimpin forum rapat penentu keputusan penting meskipun muncul perbedaan kepentingan",
        "Saya terdorong mencari cara agar proyek yang saya kawal memberi pengaruh nyata di tingkat instansi atau daerah",
        "Saya menyukai peran pengambilan keputusan yang menuntut keberanian menimbang risiko secara terukur",
        "Saya mampu menggalang komitmen kolega lintas bagian agar bergerak serempak mengejar prioritas bersama",
        "Saya nyaman memikul akuntabilitas hasil besar serta menentukan prioritas strategis tim",
        "Saya aktif mengambil prakarsa kepemimpinan ketika proyek membutuhkan penggerak utama",
    ],
    "C": [
        "Saya merasa sangat tenang apabila seluruh berkas, angka laporan, dan jadwal kerja tersusun rapi tanpa selisih sedikit pun",
        "Saya teliti menjaga konsistensi kepatuhan terhadap aturan baku, tenggat waktu, dan kelengkapan daftar periksa",
        "Saya nyaman bekerja dalam alur prosedur yang jelas, terstruktur, dan dapat dipertanggungjawabkan tiap tahapnya",
        "Saya tidak mudah melewatkan rincian kecil seperti ejaan nama, nomor dokumen, atau tanggal arsip resmi",
        "Saya lebih suka menuntaskan pekerjaan sesuai standar akuntabilitas tinggi sejak awal ketimbang mengebut berisiko salah",
        "Saya konsisten merapikan tata kelola folder dan catatan kerja agar mudah diaudit kapan saja",
        "Saya menghargai ketertiban sistem kerja yang adil, transparan, dan terprediksi hasilnya",
        "Saya memiliki disiplin tinggi menyinkronkan data administrasi agar zero-error sebelum diserahkan",
        "Saya terbiasa mendokumentasikan setiap tahapan proses secara runtut sebagai jejak audit",
        "Saya merasa puas ketika standar kepatuhan prosedural unit terjaga tanpa celah penyimpangan",
    ],
}

DIM_ORDER = ["R", "I", "A", "S", "E", "C"]

SET_FRAMES_TRIPATHA = [
    "Dalam rutinitas tugas sehari-hari:",
    "Saat berkolaborasi dalam proyek tim unit:",
    "Ketika menangani program prioritas instansi:",
    "Dalam situasi penugasan lintas bidang:",
    "Pada pengembangan peran karier ASN Anda:",
]


def generate_tripatha_pools(rng: random.Random) -> dict[str, dict[str, list[dict[str, Any]]]]:
    """
    Build 5 sets x 4 subtests matching exact proasn.bkn.go.id counts (48+48+60+12 = 168/set, 840 total):
      - tripatha_aktivitas: 48 items/set (8 x 6 dims, tracks 16/16/16)
      - tripatha_keterampilan: 48 items/set (8 x 6 dims, tracks 16/16/16)
      - tripatha_pekerjaan: 60 items/set (10 x 6 dims, tracks 20/20/20)
      - tripatha_karakter: 12 items/set (2 x 6 dims sliced cleanly per set from 10-item pool, tracks 4/4/4)
    """
    subtest_configs = [
        (
            "tripatha_aktivitas",
            "riasec_aktivitas",
            AKTIVITAS_TEMPLATES,
            8,
            ["fungsional"] * 16 + ["struktural"] * 16 + ["strategis"] * 16,
            "Sesuai Minat Saya",
            "Kurang Sesuai",
        ),
        (
            "tripatha_keterampilan",
            "riasec_keterampilan",
            KETERAMPILAN_TEMPLATES,
            8,
            ["fungsional"] * 16 + ["struktural"] * 16 + ["strategis"] * 16,
            "Mampu / Terampil",
            "Belum Terampil",
        ),
        (
            "tripatha_pekerjaan",
            "riasec_pekerjaan",
            PEKERJAAN_TEMPLATES,
            10,
            ["fungsional"] * 20 + ["struktural"] * 20 + ["strategis"] * 20,
            "Tertarik Menjalankan",
            "Kurang Tertarik",
        ),
        (
            "tripatha_karakter",
            "riasec_karakter",
            KARAKTER_TEMPLATES,
            2,
            ["fungsional"] * 4 + ["struktural"] * 4 + ["strategis"] * 4,
            "Menggambarkan Diri Saya",
            "Tidak Menggambarkan",
        ),
    ]

    seen_stems: set[str] = set()
    result: dict[str, dict[str, list[dict[str, Any]]]] = {}

    for s_idx in range(1, 6):
        set_id = f"set_{s_idx}"
        frame = SET_FRAMES_TRIPATHA[s_idx - 1]
        per_sub: dict[str, list[dict[str, Any]]] = {}

        for sub_id, sub_cat, tmpl_map, per_dim_cnt, track_pool, opt_a, opt_b in subtest_configs:
            tracks = list(track_pool)
            rng.shuffle(tracks)
            raw_items: list[dict[str, Any]] = []
            t_ptr = 0
            for d_idx, dim in enumerate(DIM_ORDER):
                prompts = tmpl_map[dim]
                if per_dim_cnt == 2:
                    selected = prompts[2 * (s_idx - 1) : 2 * s_idx]
                else:
                    assert len(prompts) == per_dim_cnt
                    selected = [prompts[(p_i + s_idx - 1) % per_dim_cnt] for p_i in range(per_dim_cnt)]
                for p_i, shifted in enumerate(selected):
                    stem = clean_text(f"{frame} {shifted}")
                    h = norm_key(stem)
                    if h in seen_stems:
                        stem = clean_text(f"{frame} (Butir {s_idx}.{d_idx+1}.{p_i+1}) {shifted}")
                        h = norm_key(stem)
                    assert h not in seen_stems, f"Collision in Tripatha: {stem}"
                    seen_stems.add(h)
                    assert_clean_content(stem, f"{sub_id}_{dim}")
                    track = tracks[t_ptr]
                    t_ptr += 1
                    raw_items.append({
                        "section_code": "tripatha",
                        "sub_category": sub_cat,
                        "competency_tag": f"{dim}:{track}",
                        "question_type": "riasec_pair",
                        "stem": stem,
                        "svg_spec_json": None,
                        "options": [
                            {"key": "A", "text": opt_a},
                            {"key": "B", "text": opt_b},
                        ],
                        "correct_option": None,
                        "option_weights": {"A": dim, "B": "-"},
                        "explanation": (
                            f"Instrumen pemetaan minat Holland RIASEC (tidak ada jawaban benar atau salah). "
                            f"Pilihan A mengindikasikan kecenderungan dimensi {dim} dan jalur {track}."
                        ),
                        "source_ref": "Instrumen Tripatha Karier Holland 48-48-60-12 ProASN 2026",
                    })
            rng.shuffle(raw_items)
            assert len(raw_items) == per_dim_cnt * 6
            per_sub[sub_id] = raw_items

        result[set_id] = per_sub

    return result


# 45 ESQ Talent DNA Items (15 Drive + 15 Network + 15 Action) - clean cross-agency ASN framing, ZERO '%' in option buttons
TALENT_45: dict[str, list[tuple[str, str, str]]] = {
    "drive": [
        ("ambitious", "Ambitious", "Saya terdorong menetapkan target kinerja yang melampaui standar minimal organisasi"),
        ("competitive", "Competitive", "Saya bersemangat ketika capaian kerja dibandingkan secara sehat dalam pemeringkatan objektif"),
        ("context", "Context", "Saya menelusuri riwayat kebijakan dan pola pengalaman sebelumnya sebelum merumuskan solusi"),
        ("directive", "Directive", "Saya nyaman mengambil kendali dan memberi arahan tegas agar tim tetap fokus pada tujuan"),
        ("exploratory", "Exploratory", "Saya senang mencari wawasan dan pendekatan kerja baru di luar kebiasaan lama"),
        ("fact_oriented", "Fact-Oriented", "Saya selalu meminta bukti data empiris sebelum menyepakati suatu kesimpulan"),
        ("flexibility", "Flexibility", "Saya tetap tenang dan cepat menyesuaikan rencana saat jadwal atau prioritas berubah mendadak"),
        ("imaginative", "Imaginative", "Saya mudah membayangkan konsep layanan masa depan yang belum pernah diterapkan sebelumnya"),
        ("inquisitive", "Inquisitive", "Saya terus mengajukan pertanyaan kritis hingga memahami secara utuh akar persoalan"),
        ("optimizer", "Optimizer", "Saya spontan mencari cara menyederhanakan alur kerja agar lebih hemat waktu dan biaya"),
        ("resilience", "Resilience", "Saya bangkit cepat dan menjaga ketenangan meski menghadapi tekanan tenggat berat"),
        ("self_confident", "Self-Confident", "Saya yakin pada keputusan berbasis kajian dan berani mempresentasikannya di forum pimpinan"),
        ("significance", "Significance", "Saya termotivasi mengerjakan tugas strategis yang memberi dampak nyata bagi banyak orang"),
        ("strategic", "Strategic", "Saya terbiasa memetakan berbagai skenario alternatif beserta risikonya sebelum bertindak"),
        ("visionary", "Visionary", "Saya sering memikirkan arah pengembangan jangka panjang organisasi lima tahun ke depan"),
    ],
    "network": [
        ("advisor", "Advisor", "Rekan kerja kerap meminta masukan saya karena saya senang membimbing mereka menemukan solusi"),
        ("affectionate", "Affectionate", "Saya membangun kehangatan dan kepedulian tulus terhadap kesejahteraan anggota tim"),
        ("articulate", "Articulate", "Saya mampu menjelaskan gagasan teknis rumit dengan bahasa lisan maupun tulisan yang jernih"),
        ("caring", "Caring", "Saya peka mendeteksi kesulitan orang lain dan langsung menawarkan bantuan sebelum diminta"),
        ("collaborator", "Collaborator", "Saya bekerja paling optimal ketika bersinergi lintas bidang dan menyatukan kekuatan tim"),
        ("convincing", "Convincing", "Saya terampil menyusun argumen persuasif untuk membangun kesepakatan pemangku kepentingan"),
        ("empathetic", "Empathetic", "Saya mudah memahami sudut pandang pihak lain meskipun berasal dari latar berbeda"),
        ("generous", "Generous", "Saya rela meluangkan waktu berbagi pengetahuan terbaik tanpa khawatir tersaingi"),
        ("harmonizer", "Harmonizer", "Saya aktif meredam ketegangan konflik dan mencari titik temu agar suasana kerja kondusif"),
        ("inclusive", "Inclusive", "Saya memastikan suara setiap anggota tim, termasuk staf yunior, didengarkan dalam rapat"),
        ("interpersonal", "Interpersonal", "Saya mudah mencairkan suasana dan membangun kedekatan dengan orang baru dikenal"),
        ("mediator", "Mediator", "Saya sering dipercaya menengahi perbedaan pendapat antarunit hingga tercapai mufakat"),
        ("networking", "Networking", "Saya aktif memperluas jejaring komunikasi lintas instansi untuk mempermudah koordinasi"),
        ("peacemaker", "Peacemaker", "Saya mengutamakan keharmonisan hubungan jangka panjang dibanding memenangkan debat sesaat"),
        ("sociable", "Sociable", "Saya memperoleh energi tambahan saat berinteraksi, berdiskusi, dan berkolaborasi bersama tim"),
    ],
    "action": [
        ("accountable", "Accountable", "Saya memegang penuh tanggung jawab atas hasil akhir pekerjaan tanpa melempar kesalahan"),
        ("active", "Active", "Saya lebih suka segera mengeksekusi langkah nyata daripada berlama-lama menunda aksi"),
        ("analytical", "Analytical", "Saya gemar memecah masalah kompleks menjadi bagian terstruktur untuk diuji logikanya"),
        ("attentive", "Attentive", "Saya cermat memeriksa detail angka, ejaan, dan kelengkapan berkas sebelum diserahkan"),
        ("collector", "Collector", "Saya rutin menghimpun referensi regulasi dan praktik baik sebagai catatan pengetahuan kerja"),
        ("consistent", "Consistent", "Saya menerapkan standar mutu dan keadilan aturan yang sama kepada semua pihak"),
        ("decisive", "Decisive", "Saya mampu menetapkan keputusan cepat meskipun berada dalam situasi informasi terbatas"),
        ("disciplined", "Disciplined", "Saya bekerja memakai daftar periksa, jadwal terstruktur, dan keteraturan tenggat"),
        ("eager", "Eager", "Saya selalu antusias menyambut proyek baru dan menyalurkan semangat positif ke dalam tim"),
        ("focused", "Focused", "Saya mampu menjaga konsentrasi penuh pada satu prioritas utama hingga tuntas"),
        ("goal_oriented", "Goal-Oriented", "Saya selalu mengaitkan aktivitas harian dengan indikator capaian hasil yang terukur"),
        ("intuitive", "Intuitive", "Saya kerap merasakan kejanggalan risiko lebih dini bahkan sebelum seluruh data terkumpul"),
        ("organizer", "Organizer", "Saya terampil menata pembagian peran, jadwal, dan logistik tim agar berjalan serempak"),
        ("perfectionist", "Perfectionist", "Saya tidak puas sebelum hasil pekerjaan mencapai kerapian serta akurasi setinggi mungkin"),
        ("systematic", "Systematic", "Saya bekerja mengikuti tahapan sistematis dari perencanaan, eksekusi, hingga evaluasi"),
    ],
}

# Clean Likert options aligned with official BKN-ESQ slider scale (Sangat Tidak Setuju .. Sangat Setuju)
DNA_CLEAN_OPTIONS = [
    {"key": "A", "text": "Sangat Tidak Setuju"},
    {"key": "B", "text": "Tidak Setuju"},
    {"key": "C", "text": "Netral"},
    {"key": "D", "text": "Setuju"},
    {"key": "E", "text": "Sangat Setuju"},
]
DNA_WEIGHTS = {"A": 0, "B": 25, "C": 50, "D": 75, "E": 100}

DNA_SET_PAIRS = [
    ("Dalam penugasan tim lintas bidang", "Dalam keseharian kerja ASN"),
    ("Saat menghadapi tenggat pelaporan padat", "Ketika menangani pekerjaan rutin unit"),
    ("Ketika berkoordinasi dengan mitra eksternal", "Pada pelaksanaan proyek percontohan baru"),
    ("Saat menyusun rencana atau evaluasi unit", "Dalam dinamika kolaborasi antarbagian"),
    ("Ketika menghadapi perubahan target kerja", "Pada pelaksanaan peran tugas mandiri"),
]


def generate_talent_dna_pools(rng: random.Random) -> dict[str, list[dict[str, Any]]]:
    """Build 5 sets x 90 items = 450 items (1 subtest talent_dna: 45 Talenta x 2, clean Likert without '%')."""
    seen_stems: set[str] = set()
    result: dict[str, list[dict[str, Any]]] = {}

    for s_idx in range(1, 6):
        set_id = f"set_{s_idx}"
        ctx_a, ctx_b = DNA_SET_PAIRS[s_idx - 1]
        q_list: list[dict[str, Any]] = []

        for cluster, talents in TALENT_45.items():
            assert len(talents) == 15
            for t_code, t_label, base_stmt in talents:
                stem1 = clean_text(f"{ctx_a}: {base_stmt}.")
                stem2 = clean_text(f"{ctx_b}: dalam praktiknya, {base_stmt[0].lower()}{base_stmt[1:]} secara konsisten.")
                for stm in (stem1, stem2):
                    h = norm_key(stm)
                    assert h not in seen_stems, f"Duplicate DNA stem: {stm}"
                    seen_stems.add(h)
                    assert_clean_content(stm, f"dna_{t_code}")
                    q_list.append({
                        "section_code": "talent_dna",
                        "sub_category": f"talent_{cluster}",
                        "competency_tag": f"{cluster}:{t_code}:{t_label}",
                        "question_type": "likert_dna",
                        "stem": stm,
                        "svg_spec_json": None,
                        "options": DNA_CLEAN_OPTIONS,
                        "correct_option": None,
                        "option_weights": DNA_WEIGHTS,
                        "explanation": (
                            f"Butir refleksi diri untuk memetakan kecenderungan bakat alami {t_label} "
                            f"pada klaster {cluster.capitalize()} tanpa jawaban benar atau salah."
                        ),
                        "source_ref": "Instrumen 45 Talent DNA ProASN 2026",
                    })
        rng.shuffle(q_list)
        assert len(q_list) == 90
        result[set_id] = q_list

    return result
