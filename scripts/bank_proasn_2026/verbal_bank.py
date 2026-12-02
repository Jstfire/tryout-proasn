"""Curated & verified Verbal & Basic Logic pool for Potensi Tes I (5 sets x 20 = 100 unique items)."""

from __future__ import annotations

import random
from typing import Any

from . import assert_clean_content, clean_text, norm_key, shuffle_4_options


# 30 verified KBBI Sinonim items (6 per set x 5 sets = 30)
SINONIM_BANK: list[tuple[str, str, list[str], str]] = [
    ("AKSELERASI", "Percepatan", ["Perlambatan", "Penundaan", "Pembatasan"], "Dalam KBBI, akselerasi berarti proses mempercepat atau percepatan."),
    ("AKUNTABEL", "Dapat dipertanggungjawabkan", ["Bersifat rahasia", "Berubah-ubah", "Tidak terukur"], "Akuntabel berarti dapat dipertanggungjawabkan secara transparan sesuai aturan."),
    ("ANOMALI", "Penyimpangan", ["Keteraturan", "Keseimbangan", "Keseragaman"], "Anomali berarti penyimpangan atau kejanggalan dari pola normal."),
    ("ASUMSI", "Dugaan sementara", ["Bukti empiris", "Kepastian mutlak", "Keputusan final"], "Asumsi adalah dugaan yang diterima sementara sebagai dasar penalaran."),
    ("OTENTIK", "Asli dan sah", ["Tiruan semata", "Meragukan", "Tidak berlaku"], "Otentik (autentik) bermakna dapat dipercaya, asli, dan sah."),
    ("DEDIKASI", "Pengabdian", ["Penolakan", "Keengganan", "Pengabaian"], "Dedikasi adalah pengorbanan tenaga, pikiran, dan waktu demi pengabdian."),
    ("DISSEMINASI", "Penyebarluasan", ["Penyembunyian", "Pembekuan", "Penghapusan"], "Diseminasi berarti penyebarluasan informasi atau gagasan kepada publik."),
    ("EFISIEN", "Tepat guna dan hemat daya", ["Berlebih-lebihan", "Lamban dan rumit", "Boros anggaran"], "Efisien berarti mampu menjalankan tugas dengan tepat, cermat, dan hemat sumber daya."),
    ("ELABORASI", "Penguraian secara cermat", ["Penghapusan total", "Penolakan mentah", "Pemendekan paksa"], "Elaborasi adalah penggarapan dan penguraian sesuatu secara tekun serta terperinci."),
    ("EMPIRIS", "Berdasarkan pengalaman dan pengamatan", ["Berdasarkan khayalan", "Bersifat spekulatif", "Tanpa pembuktian"], "Empiris berarti diperoleh dari pengamatan, percobaan, dan bukti nyata."),
    ("ESENSIAL", "Mendasar dan hakiki", ["Tambahan belaka", "Sepele", "Sementara"], "Esensial berarti sangat prinsipil, mendasar, dan perlu sekali."),
    ("EVOKATIF", "Menggugah perasaan", ["Menjemukan", "Membingungkan", "Melemahkan"], "Evokatif berarti memiliki daya untuk menggugah rasa atau kesadaran."),
    ("HIPOTESIS", "Jawaban sementara berbasis teori", ["Kesimpulan akhir", "Fakta lapangan final", "Hukum tetap"], "Hipotesis adalah anggapan dasar atau jawaban sementara yang masih perlu diuji."),
    ("IMPLEMENTASI", "Pelaksanaan penerapan", ["Penundaan agenda", "Pembatalan rencana", "Pengarsipan awal"], "Implementasi berarti pelaksanaan atau penerapan suatu rancangan kebijakan."),
    ("INISIATIF", "Prakarsa awal", ["Kepatuhan pasif", "Penolakan ide", "Ketergantungan penuh"], "Inisiatif adalah usaha atau tindakan mula-mula (prakarsa) untuk memecahkan masalah."),
    ("INTEGRITAS", "Keutuhan sikap jujur dan konsisten", ["Kecurangan terselubung", "Sikap mendua", "Kepentingan sesaat"], "Integritas mencerminkan keselarasan hati, ucapan, dan perbuatan yang jujur dan konsisten."),
    ("INTERVENSI", "Campur tangan terarah", ["Pembiaran mutlak", "Penghindaran tugas", "Pengabaian masalah"], "Intervensi adalah campur tangan atau langkah aktif untuk memengaruhi suatu keadaan."),
    ("KAPABILITAS", "Kemampuan dan kecakapan", ["Keterbatasan", "Kelemahan", "Ketidakpedulian"], "Kapabilitas berarti kemampuan atau kecakapan menjalankan peran tertentu."),
    ("KOHEREN", "Saling bertalian dan selaras", ["Terpecah belah", "Saling bertentangan", "Tidak beraturan"], "Koheren berarti berhubungan secara logis, padu, dan mudah dipahami."),
    ("KOLABORASI", "Kerja sama antar-pihak", ["Persaingan bebas", "Penghindaran mitra", "Pemisahan unit"], "Kolaborasi berarti bekerja bersama secara sinergis untuk mencapai sasaran bersama."),
    ("KOMPREHENSIF", "Menyeluruh dan luas", ["Sepotong-sepotong", "Terbatas sempit", "Dangkal"], "Komprehensif berarti mencakup keseluruhan aspek secara lengkap dan menyeluruh."),
    ("KONDUIT", "Penilaian perilaku kerja", ["Penghapusan jabatan", "Cuti tahunan", "Tunjangan perjalanan"], "Konduit adalah catatan penilaian kecakapan, kelakuan, dan kerajinan pegawai."),
    ("KONSENSUS", "Kesepakatan bersama", ["Pertentangan keras", "Keputusan sepihak", "Penolakan mutlak"], "Konsensus adalah kesepakatan kata atau permufakatan bersama setelah musyawarah."),
    ("KREDIBEL", "Dapat dipercaya", ["Meragukan", "Berpihak sempit", "Tidak konsisten"], "Kredibel berarti memiliki bukti dan rekam jejak sehingga layak dipercaya."),
    ("MITIGASI", "Tindakan mengurangi dampak risiko", ["Pembiaran bahaya", "Penambahan beban", "Penghentian layanan"], "Mitigasi adalah upaya terencana untuk mengurangi keparahan dampak risiko atau bencana."),
    ("OBJEKTIF", "Sesuai fakta tanpa prasangka", ["Dipengaruhi perasaan pribadi", "Memihak golongan", "Berdasarkan rumor"], "Objektif berarti menilai berdasarkan keadaan sebenarnya tanpa dipengaruhi pendapat pribadi."),
    ("PARADIGMA", "Kerangka berpikir acuan", ["Kesalahan tulis", "Rincian belanja", "Jadwal piket"], "Paradigma adalah model atau kerangka berpikir utama dalam memandang suatu persoalan."),
    ("PREVENTIF", "Bersifat pencegahan", ["Bersifat hukuman akhir", "Membiarkan terjadi", "Menunggu krisis"], "Preventif berarti bertindak mencegah sebelum masalah atau pelanggaran terjadi."),
    ("REDUNDAN", "Berlebih atau berulang tanpa perlu", ["Sangat ringkas", "Kekurangan bahan", "Tunggal dan unik"], "Redundan berarti berlebih-lebihan atau berulang sehingga mengurangi efisiensi."),
    ("RESILIENSI", "Ketahanan dan kemampuan pulih cepat", ["Kerapuhan mental", "Kelelahan menetap", "Ketidakacuhan"], "Resiliensi adalah daya lenting atau kemampuan bangkit kembali menghadapi tekanan."),
]

# 25 verified KBBI Antonim items (5 per set x 5 sets = 25) - EXPLICIT LAWAN KATA prompts
ANTONIM_BANK: list[tuple[str, str, list[str], str]] = [
    ("ETIS", "Tidak bermoral (melanggar norma)", ["Bermartabat", "Berintegritas", "Santun"], "Etis berarti sesuai asas moral/etika; lawan katanya adalah tidak bermoral atau melanggar norma."),
    ("AFIRMATIF", "Negatif (bersifat menolak)", ["Menguatkan", "Menyetujui", "Mendukung"], "Afirmatif berarti bersifat menguatkan atau mengiakan; lawan katanya adalah negatif atau menolak."),
    ("STAGNAN", "Dinamis dan berkembang", ["Terhenti", "Macet", "Statis"], "Stagnan berarti terhenti atau tidak bergerak maju; lawan katanya adalah dinamis dan berkembang."),
    ("ANTIPATI", "Simpati", ["Kebencian", "Ketidaksukaan", "Keengganan"], "Antipati adalah rasa tidak suka atau penolakan; lawan katanya adalah simpati."),
    ("SPORADIS", "Merata terus-menerus", ["Jarang sekali", "Tersebar acak", "Terputus-putus"], "Sporadis berarti kadang-kadang atau tidak merata; lawan katanya adalah merata dan berkelanjutan."),
    ("HOMOGEN", "Heterogen", ["Seragam", "Sejenis", "Identik"], "Homogen berarti terdiri atas unsur sejenis; lawan katanya adalah heterogen (beranekaragam)."),
    ("KONVERGEN", "Divergen (menyebar)", ["Memusat", "Menyatu", "Bertemu di satu titik"], "Konvergen berarti menuju satu titik pertemuan; lawan katanya adalah divergen (menyebar)."),
    ("EPILOG", "Prolog", ["Penutup naskah", "Kesimpulan akhir", "Ringkasan belakang"], "Epilog adalah bagian penutup karya/pidato; lawan katanya adalah prolog (bagian pembuka)."),
    ("ABSTRAK", "Konkret", ["Maya", "Tidak berwujud", "Konseptual murni"], "Abstrak berarti tidak berwujud/konseptual; lawan katanya adalah konkret (nyata berwujud)."),
    ("PROAKTIF", "Pasif menunggu", ["Antisipatif", "Berinisiatif", "Tanggap awal"], "Proaktif berarti mengambil prakarsa lebih awal; lawan katanya adalah pasif menunggu."),
    ("TRANSPARAN", "Tertutup rapat", ["Terbuka", "Jelas terlihat", "Terang-benderang"], "Transparan berarti terbuka dan mudah diawasi; lawan katanya adalah tertutup rapat."),
    ("INKLUSIF", "Eksklusif", ["Terbuka untuk semua", "Merangkul beragam pihak", "Menyeluruh"], "Inklusif berarti merangkul semua pihak; lawan katanya adalah eksklusif (khusus kalangan terbatas)."),
    ("OPTIMIS", "Pesimis", ["Penuh harap", "Percaya diri", "Bersemangat maju"], "Optimis berarti selalu berpengharapan baik; lawan katanya adalah pesimis."),
    ("MONOTON", "Bervariasi", ["Serba sama", "Membosankan", "Berulang tetap"], "Monoton berarti selalu sama dan tidak berubah; lawan katanya adalah bervariasi."),
    ("SENTRALISASI", "Desentralisasi", ["Pemusatan wewenang", "Penyatuan kendali", "Penggabungan pusat"], "Sentralisasi adalah pemusatan wewenang; lawan katanya adalah desentralisasi (pelimpahan wewenang)."),
    ("PREMATUR", "Terlambat dari waktu", ["Terlalu dini", "Belum matang", "Tergesa-gesa"], "Prematur berarti terjadi sebelum waktunya; lawan katanya adalah terlambat dari waktu yang semestinya."),
    ("AKURAT", "Meleset keliru", ["Tepat sasaran", "Saksama", "Teliti"], "Akurat berarti teliti, saksama, dan tepat; lawan katanya adalah meleset atau keliru."),
    ("KONSISTEN", "Labil berubah-ubah", ["Ajeg", "Tetap pendirian", "Selaras terus"], "Konsisten berarti tetap dan selaras; lawan katanya adalah labil atau berubah-ubah."),
    ("MAYORITAS", "Minoritas", ["Kelompok terbanyak", "Sebagian besar", "Dominan jumlah"], "Mayoritas adalah jumlah golongan terbanyak; lawan katanya adalah minoritas."),
    ("KONSTRUKTIF", "Destruktif", ["Membangun", "Memperbaiki", "Menyempurnakan"], "Konstruktif berarti bersifat membina dan membangun; lawan katanya adalah destruktif (merusak)."),
    ("MANDIRI", "Bergantung pada pihak lain", ["Swadaya", "Berdiri sendiri", "Otonom"], "Mandiri berarti mampu berdiri sendiri; lawan katanya adalah bergantung pada pihak lain."),
    ("FLEKSIBEL", "Kaku tidak luwes", ["Luwes", "Adaptif", "Mudah menyesuaikan"], "Fleksibel berarti luwes dan mudah menyesuaikan diri; lawan katanya adalah kaku."),
    ("SUBJEKTIF", "Objektif sesuai fakta", ["Berpihak perasaan", "Pendapat pribadi", "Penuh prasangka"], "Subjektif berdasar pandangan pribadi; lawan katanya adalah objektif (sesuai fakta)."),
    ("DISIPLIN", "Ceroboh melanggar aturan", ["Tertib", "Taat jadwal", "Patuh prosedur"], "Disiplin berarti taat dan patuh aturan; lawan katanya adalah ceroboh atau melanggar aturan."),
    ("EFEKTIF", "Sia-sia tanpa hasil", ["Berhasil guna", "Tepat sasaran", "Berdampak nyata"], "Efektif berarti berhasil mencapai sasaran; lawan katanya adalah sia-sia tanpa hasil."),
]

# 25 verified Analogi items (5 per set x 5 sets = 25) - cross-agency ASN / general logic
ANALOGI_BANK: list[tuple[str, str, list[str], str]] = [
    ("INSPEKTORAT : PENGAWASAN", "ARSIPARIS : KEARSIPAN", ["DOKTER : RESEP", "HAKIM : GEDUNG", "RAPAT : KURSI"], "Inspektorat menjalankan fungsi pengawasan; arsiparis menjalankan fungsi kearsipan."),
    ("VALIDASI : AKURAT", "ENKRIPSI : AMAN", ["CETAK : KERTAS", "RAPAT : LAMA", "KIRIM : JAUH"], "Validasi bertujuan membuat data akurat; enkripsi bertujuan membuat data aman."),
    ("REGULASI : KEPATUHAN", "PELATIHAN : KOMPETENSI", ["CUTI : LIBURAN", "MEJA : KANTOR", "SURAT : AMPLOP"], "Regulasi ditujukan untuk kepatuhan; pelatihan ditujukan untuk meningkatkan kompetensi."),
    ("MERIT : KINERJA", "PROMOSI : PRESTASI", ["MUTASI : GEDUNG", "ABSENSI : KERTAS", "SERAGAM : WARNA"], "Sistem merit bertumpu pada kinerja; promosi jabatan bertumpu pada prestasi kerja."),
    ("INOVASI : PEMBARUAN", "EVALUASI : PENILAIAN", ["DISTRIBUSI : GUDANG", "ANGGARAN : BELANJA", "KOORDINASI : TUNGGU"], "Inovasi bersinonim dengan pembaruan; evaluasi bersinonim dengan penilaian."),
    ("OBJEKTIF : FAKTA", "SUBJEKTIF : OPINI", ["RESMI : STAMPEL", "STATIS : DINAMIS", "TERBUKA : RAHASIA"], "Penilaian objektif berdasar fakta; penilaian subjektif berdasar opini pribadi."),
    ("PROAKTIF : ANTISIPATIF", "REAKTIF : PASIF", ["AKTIF : LAMBAT", "KRITIS : ACUH", "DINAMIS : KAKU"], "Proaktif sejalan dengan sikap antisipatif; reaktif cenderung bersikap pasif menunggu kejadian."),
    ("TRANSPARAN : TERBUKA", "AKUNTABEL : DIPERTANGGUNGJAWABKAN", ["EFEKTIF : LAMBAT", "EFISIEN : BOROS", "KOMPETEN : SEDERHANA"], "Transparan berarti terbuka; akuntabel berarti dapat dipertanggungjawabkan."),
    ("KOMUNIKASI : PESAN", "TRANSPORTASI : PENUMPANG", ["KEUANGAN : KALKULATOR", "PUBLIKASI : CETAKAN", "ARSIP : RAK"], "Komunikasi memindahkan pesan; transportasi memindahkan penumpang."),
    ("SINERGI : KOLABORASI", "KONFLIK : PERTENTANGAN", ["HARMONI : GADUH", "KONSENSUS : TOLAKAN", "DELEGASI : PENAHANAN"], "Sinergi bermakna kolaborasi; konflik bermakna pertentangan."),
    ("KUANTITATIF : ANGKA", "KUALITATIF : NARASI", ["DIGITAL : KERTAS", "VERBAL : GAMBAR", "SPASIAL : WAKTU"], "Data kuantitatif berwujud angka; data kualitatif berwujud narasi/deskripsi."),
    ("KREDIBEL : DIPERCAYA", "RELEVAN : SESUAI", ["OTENTIK : PALSU", "REDUNDAN : RINGKAS", "ANOMALI : NORMAL"], "Kredibel berarti dapat dipercaya; relevan berarti sesuai dengan kebutuhan."),
    ("KOMPAS : ARAH", "TERMOMETER : SUHU", ["PENGGARIS : BERAT", "TIMBANGAN : PANJANG", "JAM : JARAK"], "Kompas alat mengukur/menentukan arah; termometer alat mengukur suhu."),
    ("PENCEGAHAN : RISIKO", "PERAWATAN : KERUSAKAN", ["PENGADAAN : DOKUMEN", "PENGIRIMAN : PAKET", "PENYIMPANAN : GUDANG"], "Pencegahan menekan munculnya risiko; perawatan mencegah terjadinya kerusakan."),
    ("BENDAHARA : KEUANGAN", "PUSTAKAWAN : PERPUSTAKAAN", ["SOPIR : BENSIN", "PETUGAS : MEJA", "SEKRETARIS : KURSI"], "Bendahara mengelola urusan keuangan; pustakawan mengelola urusan perpustakaan."),
    ("PETA : WILAYAH", "DENAH : BANGUNAN", ["KAMUS : ANGKA", "KALENDER : WARNA", "NOTA : GEDUNG"], "Peta menggambarkan tata letak wilayah; denah menggambarkan tata letak bangunan."),
    ("RANCANGAN : PROYEK", "KERANGKA : KARANGAN", ["SEMEN : CAT", "KUNCI : PINTU", "BOLA : LAPANGAN"], "Rancangan menjadi dasar penyusunan proyek; kerangka menjadi dasar penyusunan karangan."),
    ("DATA : INFORMASI", "BAHAN BAKU : PRODUK", ["MEJA : KAYU", "BAJU : KAIN", "HUJAN : AWAN"], "Data diolah menghasilkan informasi; bahan baku diolah menghasilkan produk."),
    ("NOTULEN : RAPAT", "RISALAH : SIDANG", ["KWITANSI : GUDANG", "SERTIFIKAT : JALAN", "TIKET : KERETA"], "Notulen adalah catatan resmi rapat; risalah adalah catatan resmi jalannya sidang."),
    ("OTORISASI : IZIN", "VERIFIKASI : PEMBUKTIAN", ["ARSIP : HILANG", "MUTASI : TETAP", "DELEGASI : TUNGGAL"], "Otorisasi berkaitan dengan pemberian izin; verifikasi berkaitan dengan pembuktian kebenaran."),
    ("SANKSI : PELANGGARAN", "PENGHARGAAN : PRESTASI", ["TEGURAN : KEPATUHAN", "CUTI : KEHADIRAN", "IJAZAH : UJIAN"], "Sanksi diberikan atas pelanggaran; penghargaan diberikan atas prestasi."),
    ("AKREDITASI : MUTU", "AUDIT : KEPATUHAN", ["PROMOSI : GAJI", "DIKLAT : RUANGAN", "SURAT : TINTA"], "Akreditasi menilai tingkat mutu; audit memeriksa tingkat kepatuhan prosedur."),
    ("ANTARA : TENGAH", "AWAL : PANGKAL", ["AKHIR : MULA", "PUNCAK : DASAR", "LUAR : DALAM"], "Antara berkaitan dengan posisi tengah; awal bersesuaian dengan pangkal."),
    ("HIPOTESIS : PENGUJIAN", "RENCANA : PELAKSANAAN", ["JAWABAN : PERTANYAAN", "HASIL : PROSES", "PENUTUP : PEMBUKA"], "Hipotesis diikuti pengujian; rencana diikuti pelaksanaan."),
    ("MENTOR : BIMBINGAN", "KONSELOR : KONSELING", ["KURIR : GUDANG", "AUDITOR : KERTAS", "PENULIS : BUKU"], "Mentor berperan memberi bimbingan; konselor berperan memberi layanan konseling."),
]

# 20 verified 2-premise Syllogism items (4 per set x 5 sets = 20) - zero BPS jargon
SILOGISME_BANK: list[tuple[str, str, list[str], str]] = [
    (
        "Semua ASN wajib menjaga netralitas dalam pemilu. Sebagian peserta rapat koordinasi hari ini adalah ASN. Kesimpulan yang paling tepat adalah ...",
        "Sebagian peserta rapat koordinasi hari ini wajib menjaga netralitas dalam pemilu.",
        ["Semua peserta rapat koordinasi hari ini adalah ASN.", "Tidak ada peserta rapat koordinasi yang wajib menjaga netralitas.", "Semua yang menjaga netralitas adalah peserta rapat koordinasi."],
        "Karena sebagian peserta rapat termasuk himpunan ASN dan seluruh ASN wajib netral, maka sebagian peserta rapat wajib menjaga netralitas.",
    ),
    (
        "Jika sebuah berkas usulan memenuhi syarat administrasi, maka sistem menerbitkan nomor registrasi. Berkas unit A tidak mendapat nomor registrasi. Kesimpulan yang sah adalah ...",
        "Berkas unit A tidak memenuhi syarat administrasi.",
        ["Berkas unit A tetap memenuhi syarat administrasi.", "Semua berkas unit lain juga ditolak sistem.", "Sistem tidak dapat memproses nomor registrasi."],
        "Menggunakan modus tollens (P -> Q, bukan Q, maka bukan P): karena tidak terbit nomor registrasi, berkas unit A tidak memenuhi syarat.",
    ),
    (
        "Semua analis kebijakan yang mengikuti lokakarya menguasai teknik penyusunan naskah akademik. Tidak ada pegawai yang enggan membaca riset menguasai teknik penyusunan naskah akademik. Kesimpulan yang sah adalah ...",
        "Tidak ada pegawai yang enggan membaca riset merupakan analis kebijakan peserta lokakarya.",
        ["Sebagian pegawai yang enggan membaca riset adalah analis kebijakan peserta lokakarya.", "Semua pegawai yang menguasai naskah akademik adalah peserta lokakarya.", "Pegawai yang mengikuti lokakarya enggan membaca riset."],
        "Peserta lokakarya berada dalam himpunan penguasaan naskah akademik, sedangkan kelompok yang enggan membaca riset berada di luarnya, sehingga tidak beririsan.",
    ),
    (
        "Semua layanan terpadu menerapkan sistem antrean daring. Sebagian loket layanan terpadu juga menyediakan loket prioritas lansia. Kesimpulan yang pasti benar adalah ...",
        "Sebagian loket yang menyediakan prioritas lansia menerapkan sistem antrean daring.",
        ["Semua loket prioritas lansia tidak memakai antrean daring.", "Semua sistem antrean daring hanya melayani lansia.", "Tidak ada layanan terpadu yang melayani lansia."],
        "Loket prioritas lansia pada layanan terpadu merupakan bagian dari layanan terpadu yang seluruhnya memakai antrean daring.",
    ),
    (
        "Setiap pegawai yang ditugaskan dalam tim audit internal wajib bebas dari benturan kepentingan. Dina merupakan anggota tim audit internal tahun ini. Kesimpulan yang tepat adalah ...",
        "Dina wajib bebas dari benturan kepentingan.",
        ["Semua pegawai yang bebas benturan kepentingan adalah tim audit internal.", "Dina tidak boleh memeriksa dokumen apa pun.", "Hanya Dina yang bebas dari benturan kepentingan."],
        "Mengikuti silogisme kategoris universal (Semua A adalah B; Dina adalah A; maka Dina adalah B).",
    ),
    (
        "Jika server cadangan aktif, maka layanan pengajuan daring tidak terputus saat pemeliharaan jaringan. Saat ini layanan pengajuan daring tetap berjalan tanpa terputus. Kesimpulan yang paling tepat adalah ...",
        "Layanan pengajuan daring berjalan lancar, namun belum dapat dipastikan hanya disebabkan oleh server cadangan aktif.",
        ["Server cadangan pasti dalam keadaan rusak.", "Semua server utama pasti telah dimatikan.", "Pemeliharaan jaringan tidak mungkin pernah dilakukan."],
        "Dari P -> Q dan Q benar, P belum tentu satu-satunya sebab (menghindari kesesatan afirmasi konsekuen). Pernyataan yang sah hanya menegaskan kondisi Q tanpa memaksakan P.",
    ),
    (
        "Semua dokumen kontrak pengadaan diarsipkan di repositori digital dan diberi kode klasifikasi. Sebagian dokumen yang diberi kode klasifikasi diverifikasi inspektorat minggu ini. Kesimpulan yang pasti benar adalah ...",
        "Semua dokumen kontrak pengadaan diberi kode klasifikasi.",
        ["Semua dokumen kontrak pengadaan pasti diverifikasi minggu ini.", "Tidak ada dokumen kontrak pengadaan di repositori digital.", "Hanya dokumen kontrak yang memiliki kode klasifikasi."],
        "Premis pertama secara langsung menjamin bahwa seluruh dokumen kontrak diarsipkan sekaligus diberi kode klasifikasi; irisan verifikasi belum pasti mencakup kontrak.",
    ),
    (
        "Semua peserta orientasi CPNS wajib lulus pelatihan etika pelayanan publik. Tidak ada peserta yang melanggar disiplin berat dapat lulus pelatihan tersebut. Kesimpulan yang sah adalah ...",
        "Peserta orientasi CPNS yang melanggar disiplin berat tidak dapat lulus orientasi.",
        ["Semua peserta yang lulus pelatihan pasti pernah melanggar disiplin.", "Sebagian pelanggar disiplin berat tetap lulus pelatihan etika.", "Orientasi CPNS tidak mensyaratkan kepatuhan disiplin."],
        "Syarat lulus orientasi adalah lulus pelatihan etika, sementara pelanggar disiplin berat tidak dapat lulus pelatihan etika.",
    ),
    (
        "Jika sebuah kabupaten menerapkan SPBE terpadu, maka pertukaran data antar-perangkat daerah lebih cepat. Kabupaten Maju belum memiliki pertukaran data antar-perangkat daerah yang cepat. Kesimpulan yang sah adalah ...",
        "Kabupaten Maju belum menerapkan SPBE terpadu.",
        ["Kabupaten Maju sudah menerapkan SPBE terpadu secara penuh.", "Tidak ada kabupaten lain yang menerapkan SPBE.", "Perangkat daerah Kabupaten Maju tidak memerlukan data."],
        "Berdasarkan modus tollens (P -> Q, bukan Q, maka bukan P), belum tercapainya Q menunjukkan P belum diterapkan.",
    ),
    (
        "Semua arsiparis terampil mampu menyusun daftar retensi arsip. Sebagian pegawai di bagian umum adalah arsiparis terampil. Kesimpulan yang benar adalah ...",
        "Sebagian pegawai di bagian umum mampu menyusun daftar retensi arsip.",
        ["Semua pegawai di bagian umum adalah arsiparis terampil.", "Tidak ada pegawai di bagian umum yang memahami retensi arsip.", "Semua penyusun daftar retensi bertugas di bagian umum."],
        "Sebagian pegawai bagian umum termasuk arsiparis terampil, sehingga mereka mewarisi kemampuan menyusun daftar retensi arsip.",
    ),
    (
        "Setiap penerima beasiswa tugas belajar wajib menandatangani perjanjian ikatan dinas. Riko bukan pegawai yang menandatangani perjanjian ikatan dinas. Kesimpulan yang tepat adalah ...",
        "Riko bukan penerima beasiswa tugas belajar.",
        ["Riko tetap menerima beasiswa tugas belajar.", "Semua pegawai ikatan dinas pasti menerima tugas belajar.", "Riko wajib mengembalikan dokumen ke bagian arsip."],
        "Dengan modus tollens, karena tidak memenuhi syarat wajib (menandatangani ikatan dinas), Riko bukan penerima tugas belajar.",
    ),
    (
        "Semua permohonan informasi publik wajib dijawab dalam batas waktu undang-undang. Surat dari warga X adalah permohonan informasi publik. Kesimpulan yang sah adalah ...",
        "Surat dari warga X wajib dijawab dalam batas waktu undang-undang.",
        ["Surat dari warga X tidak perlu ditanggapi bila hari libur.", "Semua surat masuk ke instansi adalah permohonan informasi publik.", "Hanya warga X yang berhak mendapat jawaban tepat waktu."],
        "Penarikan kesimpulan deduktif langsung: surat warga X anggota kelas permohonan informasi publik.",
    ),
    (
        "Tidak ada pelaporan keuangan yang dinyatakan wajar tanpa bukti transaksi yang sah. Laporan unit B memiliki seluruh bukti transaksi yang sah dan telah lolos verifikasi. Kesimpulan yang paling tepat adalah ...",
        "Laporan unit B memenuhi syarat bukti transaksi untuk dinilai wajar.",
        ["Semua laporan tanpa bukti sah tetap dinyatakan wajar.", "Laporan unit B pasti ditolak tim pemeriksa.", "Bukti transaksi sah tidak berpengaruh pada penilaian laporan."],
        "Kepemilikan bukti sah merupakan syarat mutlak kelayakan (syarat perlu); dengan bukti sah, syarat tersebut telah terpenuhi.",
    ),
    (
        "Semua bendahara pengeluaran wajib mengaktifkan autentikasi dua faktor pada aplikasi perbendaharaan. Sebagian staf keuangan tidak bertugas sebagai bendahara pengeluaran. Kesimpulan yang pasti benar adalah ...",
        "Pegawai yang tidak mengaktifkan autentikasi dua faktor pasti bukan bendahara pengeluaran.",
        ["Staf keuangan selain bendahara dilarang memakai autentikasi dua faktor.", "Semua staf keuangan adalah bendahara pengeluaran.", "Autentikasi dua faktor hanya berlaku untuk laporan tahunan."],
        "Kontraposisi pernyataan 'Semua A adalah B' adalah 'Bukan B pasti bukan A'.",
    ),
    (
        "Jika rapat pimpinan memutuskan percepatan layanan, maka SOP meja layanan segera disederhanakan. Rapat pimpinan kemarin memutuskan percepatan layanan. Kesimpulan yang sah adalah ...",
        "SOP meja layanan segera disederhanakan.",
        ["SOP meja layanan ditambah tahapannya.", "Rapat pimpinan membatalkan seluruh layanan meja.", "Percepatan layanan ditunda hingga tahun depan."],
        "Dengan modus ponens (P -> Q dan P terjadi), konsekuen Q (penyederhanaan SOP) pasti berlaku.",
    ),
    (
        "Semua gedung pelayanan masyarakat wajib menyediakan jalur landai ramah disabilitas. Kantor Kecamatan Sejahtera adalah gedung pelayanan masyarakat. Kesimpulan yang pasti benar adalah ...",
        "Kantor Kecamatan Sejahtera wajib menyediakan jalur landai ramah disabilitas.",
        ["Hanya Kantor Kecamatan Sejahtera yang melayani disabilitas.", "Sebagian gedung pelayanan masyarakat dilarang membangun jalur landai.", "Kantor Kecamatan Sejahtera bukan gedung pelayanan publik."],
        "Deduksi langsung: anggota kategori gedung pelayanan masyarakat wajib memenuhi standar aksesibilitas.",
    ),
    (
        "Semua pranata komputer menguasai dasar pengelolaan jaringan. Budi tidak menguasai dasar pengelolaan jaringan. Kesimpulan yang sah adalah ...",
        "Budi bukan pranata komputer.",
        ["Budi adalah pranata komputer senior.", "Semua pegawai non-pranata juga menguasai jaringan.", "Sebagian pranata komputer tidak menguasai dasar jaringan."],
        "Kontraposisi valid: tidak memiliki sifat wajib B membuktikan Budi bukan anggota kelompok A.",
    ),
    (
        "Sebagian pegawai yang bertugas di posko pengaduan menguasai bahasa isyarat dasar. Semua petugas posko pengaduan mengikuti pelatihan komunikasi empatik. Kesimpulan yang tepat adalah ...",
        "Semua petugas posko pengaduan yang menguasai bahasa isyarat dasar telah mengikuti pelatihan komunikasi empatik.",
        ["Semua peserta pelatihan komunikasi empatik menguasai bahasa isyarat.", "Tidak ada petugas posko pengaduan yang mengikuti pelatihan empatik.", "Hanya penguasa bahasa isyarat yang boleh bertugas di posko."],
        "Karena semua petugas posko mengikuti pelatihan empatik, irisan yang menguasai bahasa isyarat otomatis juga mengikuti pelatihan tersebut.",
    ),
    (
        "Jika cadangan daya listrik gedung aktif otomatis, maka server pelayanan tetap menyala saat pemadaman PLN. Saat pemadaman PLN terjadi, cadangan daya listrik gedung aktif otomatis. Kesimpulan yang sah adalah ...",
        "Server pelayanan tetap menyala saat pemadaman PLN.",
        ["Server pelayanan otomatis mati saat pemadaman.", "Pemadaman PLN merusak seluruh jaringan.", "Cadangan daya tidak berfungsi saat dibutuhkan."],
        "Modus ponens langsung: syarat P terpenuhi, maka akibat Q (server tetap menyala) terjadi.",
    ),
    (
        "Semua pegawai yang menerima tunjangan kinerja berhak mendapat penilaian SKP periodik. Tidak ada pegawai berstatus magang yang menerima tunjangan kinerja. Kesimpulan yang paling tepat adalah ...",
        "Pegawai berstatus magang tidak termasuk kelompok penerima tunjangan kinerja yang dibahas dalam ketentuan tersebut.",
        ["Semua pegawai berstatus magang menerima tunjangan kinerja penuh.", "Penilaian SKP hanya diberikan kepada pegawai magang.", "Sebagian pegawai magang berhak menerima tunjangan kinerja."],
        "Premis kedua menegaskan himpunan pegawai magang terpisah dari penerima tunjangan kinerja.",
    ),
]


def generate_tes1_verbal_pool(rng: random.Random) -> list[dict[str, Any]]:
    """Build 5 distinct sets x 20 curated Verbal items = 100 unique items."""
    assert len(SINONIM_BANK) == 30
    assert len(ANTONIM_BANK) == 25
    assert len(ANALOGI_BANK) == 25
    assert len(SILOGISME_BANK) == 20

    sets: list[list[dict[str, Any]]] = [[] for _ in range(5)]
    seen_stems: set[str] = set()

    def build_item(stem: str, ans: str, wrongs: list[str], expl: str, tag: str) -> dict[str, Any]:
        stem_c = clean_text(stem)
        expl_c = clean_text(expl)
        assert_clean_content(stem_c, tag)
        assert_clean_content(expl_c, tag)
        for o in [ans] + wrongs:
            assert_clean_content(clean_text(o), tag)
        h = norm_key(stem_c)
        if h in seen_stems:
            raise ValueError(f"Duplicate verbal stem: {stem_c}")
        seen_stems.add(h)
        opts, ans_key = shuffle_4_options(rng, ans, wrongs, tag)
        return {
            "section_code": "potensi",
            "sub_category": "verbal",
            "competency_tag": "verbal",
            "question_type": "mcq",
            "stem": stem_c,
            "svg_spec_json": None,
            "options": opts,
            "correct_option": ans_key,
            "option_weights": None,
            "explanation": expl_c,
            "source_ref": "Bank Verbal & Logika Dasar ProASN 2026",
        }

    # Distribute cleanly: 6 sinonim, 5 antonim, 5 analogi, 4 silogisme per set (20 total)
    for s_idx in range(5):
        for i in range(6):
            w, ans, wrongs, expl = SINONIM_BANK[s_idx * 6 + i]
            stem = f"Pilih SINONIM (padanan kata) yang paling tepat untuk kata: {w}"
            sets[s_idx].append(build_item(stem, ans, wrongs, expl, f"sin_{w}"))
        for i in range(5):
            w, ans, wrongs, expl = ANTONIM_BANK[s_idx * 5 + i]
            stem = f"Pilih LAWAN KATA (antonim) yang paling tepat untuk kata: {w}"
            sets[s_idx].append(build_item(stem, ans, wrongs, expl, f"ant_{w}"))
        for i in range(5):
            pair, ans, wrongs, expl = ANALOGI_BANK[s_idx * 5 + i]
            stem = f"Pilih pasangan kata yang memiliki hubungan ANALOGI paling tepat dengan: {pair}"
            sets[s_idx].append(build_item(stem, ans, wrongs, expl, f"ana_{s_idx}_{i}"))
        for i in range(4):
            stem, ans, wrongs, expl = SILOGISME_BANK[s_idx * 4 + i]
            sets[s_idx].append(build_item(stem, ans, wrongs, expl, f"sil_{s_idx}_{i}"))

    # Flatten in set order: 100 items
    out: list[dict[str, Any]] = []
    for s in sets:
        rng.shuffle(s)
        out.extend(s)
    assert len(out) == 100
    return out
