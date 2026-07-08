const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { Resend } = require('resend');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { collection } = require('./db');

// ─── JWT Oturum Altyapısı ───────────────────────────────────────
const JWT_SECRET = process.env.JWT_SECRET || 'vesta-dev-secret';
if (!process.env.JWT_SECRET) {
    console.warn('[GÜVENLİK] JWT_SECRET tanımlı değil — geliştirme anahtarı kullanılıyor. Canlıda .env dosyasına güçlü bir JWT_SECRET ekleyin!');
}

const signToken = (payload) => jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });

// Rol bazlı erişim: requireAuth('admin', 'office') gibi kullanılır.
// Rol listesi boşsa herhangi bir geçerli oturum yeterlidir.
const requireAuth = (...roles) => (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
        return res.status(401).json({ success: false, error: 'Bu işlem için oturum açmanız gereklidir.' });
    }
    try {
        const payload = jwt.verify(token, JWT_SECRET);
        if (roles.length && !roles.includes(payload.role)) {
            return res.status(403).json({ success: false, error: 'Bu işlem için yetkiniz bulunmuyor.' });
        }
        req.auth = payload;
        next();
    } catch {
        return res.status(401).json({ success: false, error: 'Oturum geçersiz veya süresi dolmuş. Lütfen tekrar giriş yapın.' });
    }
};

// Seed verilerindeki düz metin şifreleri ilk yüklemede bcrypt hash'ine çevirir
const hashSeedPasswords = (arr) => arr.map(item =>
    item.password && !String(item.password).startsWith('$2')
        ? { ...item, password: bcrypt.hashSync(item.password, 10) }
        : item
);

// Çevre değişkenlerini yükle
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Resend istemcisini başlat
const resend = new Resend(process.env.RESEND_API_KEY);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'dist')));

// Kayıtlı Yatırımcı Üyeler — seed verisi (ilk çalıştırmada SQLite'a yazılır)
const membersSeed = [
    {
        id: "1",
        name: "Mehmet Can",
        email: "investor@vestaglobal.com",
        password: "investor2026",
        phone: "+90 555 444 3322",
        lastActive: "22.06.2026, 01:54:12"
    },
    {
        id: "2",
        name: "Murat Yılmaz",
        email: "murat.investor@gmail.com",
        password: "investor2026",
        phone: "+90 532 999 8877",
        lastActive: "-"
    },
    {
        id: "3",
        name: "Selin Demir",
        email: "selin.investor@gmail.com",
        password: "investor2026",
        phone: "+90 544 888 7766",
        lastActive: "-"
    }
];

const members = collection('members', hashSeedPasswords(membersSeed));

// Kayıtlı Acenteler / Emlak Ofisleri — seed verisi
const officesSeed = [
    {
        id: "1",
        name: "Altın Ortak Acente",
        email: "agency@vestaglobal.com",
        password: "agency2026",
        phone: "+90 212 999 8877",
        region: "İstanbul / Beşiktaş",
        status: "Gold Partner",
        code: "VESTA-AGENCY-2026",
        lastActive: "22.06.2026, 20:30:12",
        employees: [
            {
                id: "1-1",
                name: "Caner Yılmaz",
                email: "caner@altinortak.com",
                role: "Lüks Konut Uzmanı",
                code: "VESTA-ALTIN-CANER-8811",
                lastActive: "22.06.2026, 19:40:12"
            },
            {
                id: "1-2",
                name: "Elif Demir",
                email: "elif@altinortak.com",
                role: "Ticari Gayrimenkul Danışmanı",
                code: "VESTA-ALTIN-ELIF-5522",
                lastActive: "-"
            },
            {
                id: "1-3",
                name: "Hakan Kaya",
                email: "hakan@altinortak.com",
                role: "Arsa Yatırım Uzmanı",
                code: "VESTA-ALTIN-HAKAN-3344",
                lastActive: "-"
            }
        ]
    },
    {
        id: "2",
        name: "Bodrum Lüks Emlak",
        email: "bodrum@vestapartner.com",
        password: "bodrum2026",
        phone: "+90 252 444 8899",
        region: "Muğla / Bodrum",
        status: "Silver Partner",
        code: "VESTA-BODRUM-2026",
        lastActive: "22.06.2026, 18:15:44",
        employees: [
            {
                id: "2-1",
                name: "Murat Koç",
                email: "murat@bodrumemlak.com",
                role: "Bodrum Bölge Danışmanı",
                code: "VESTA-BODRUM-MURAT-4411",
                lastActive: "-"
            },
            {
                id: "2-2",
                name: "Zeynep Arslan",
                email: "zeynep@bodrumemlak.com",
                role: "Lüks Portföy Yöneticisi",
                code: "VESTA-BODRUM-ZEYNEP-2233",
                lastActive: "-"
            },
            {
                id: "2-3",
                name: "Burak Çelik",
                email: "burak@bodrumemlak.com",
                role: "Gayrimenkul Yatırım Danışmanı",
                code: "VESTA-BODRUM-BURAK-6677",
                lastActive: "-"
            }
        ]
    },
    {
        id: "3",
        name: "Ege Gayrimenkul Yatırım",
        email: "ege@vestapartner.com",
        password: "ege2026",
        phone: "+90 232 555 1234",
        region: "İzmir / Çeşme",
        status: "Bronz Partner",
        code: "VESTA-EGE-2026",
        lastActive: "21.06.2026, 11:24:18",
        employees: [
            {
                id: "3-1",
                name: "Aslı Tandoğan",
                email: "asli@egegayrimenkul.com",
                role: "Çeşme Bölge Sorumlusu",
                code: "VESTA-EGE-ASLI-1122",
                lastActive: "-"
            },
            {
                id: "3-2",
                name: "Gökhan Avcı",
                email: "gokhan@egegayrimenkul.com",
                role: "Yatırım Finansman Danışmanı",
                code: "VESTA-EGE-GOKHAN-9988",
                lastActive: "-"
            },
            {
                id: "3-3",
                name: "Merve Bulut",
                email: "merve@egegayrimenkul.com",
                role: "Konut ve Ticari Satış Danışmanı",
                code: "VESTA-EGE-MERVE-7766",
                lastActive: "-"
            }
        ]
    }
];

const offices = collection('offices', hashSeedPasswords(officesSeed));

// Üye Talepleri — seed verisi
const leadsSeed = [
    {
        id: "1",
        type: "Bireysel",
        name: "Ahmet Yılmaz",
        email: "ahmet.yilmaz@gmail.com",
        phone: "+90 532 111 2233",
        subject: "Yeni Gayrimenkul Yatırım Talebi (Alım) - Ahmet Yılmaz",
        date: "22.06.2026, 00:45:12",
        details: {
            fullName: "Ahmet Yılmaz",
            email: "ahmet.yilmaz@gmail.com",
            phone: "+90 532 111 2233",
            transactionType: "alim",
            alimService: "Lüks Konut & Villa",
            alimCity: "Muğla",
            alimDistrict: "Bodrum",
            alimBudget: "15M - 30M ₺",
            alimReturn: "Yüksek Kira Getirisi",
            alimDuration: "Orta Vadeli (3 - 7 Yıl)"
        }
    },
    {
        id: "2",
        type: "Bireysel",
        name: "Elif Kaya",
        email: "elif.kaya@outlook.com",
        phone: "+90 544 333 4455",
        subject: "Yeni Gayrimenkul Yatırım Talebi (Satım) - Elif Kaya",
        date: "21.06.2026, 18:20:44",
        details: {
            fullName: "Elif Kaya",
            email: "elif.kaya@outlook.com",
            phone: "+90 544 333 4455",
            transactionType: "satim",
            satimType: "konut",
            satimCity: "İstanbul",
            satimDistrict: "Beşiktaş",
            satimTitle: "kat_mulkiyeti",
            satimAda: "450",
            satimParsel: "12",
            satimArea: "185",
            satimPrice: "24.500.000 ₺"
        }
    },
    {
        id: "3",
        type: "Kurumsal",
        name: "Marmara Lojistik A.Ş. (Yetkili: Selim Şahin)",
        email: "sahin@marmaralojistik.com",
        phone: "+90 216 555 7788",
        subject: "Yeni B2B Kurumsal Yatırım Talebi Formu - Marmara Lojistik A.Ş.",
        date: "21.06.2026, 14:15:30",
        details: {
            companyName: "Marmara Lojistik A.Ş.",
            taxInfo: "Kadıköy V.D. - 9876543210",
            contactPerson: "Selim Şahin",
            email: "sahin@marmaralojistik.com",
            phone: "+90 216 555 7788",
            budgetRange: "100-250m",
            investmentCategory: "sanayi",
            investmentDetails: "Çorlu veya Gebze Organize Sanayi Bölgesinde tır manevra alanına sahip 20.000 m² kapalı depo alanı arıyoruz."
        }
    }
];

const leads = collection('leads', leadsSeed);

// E-posta Tasarım Şablonu (HTML) - Dinamik B2B/B2C Uyumlu
const buildHtmlEmail = (subject, data) => {
    let tableRows = '';
    
    // Türkçe başlık haritalaması
    const labelMapping = {
        name: 'Ad Soyad',
        fullName: 'Ad Soyad',
        contactName: 'Yetkili Adı Soyadı',
        contactPerson: 'Yetkili Adı Soyadı',
        phone: 'Telefon',
        email: 'E-posta',
        country: 'Yaşadığı Ülke',
        companyName: 'Firma Unvanı',
        taxInfo: 'Vergi Bilgileri',
        taxOffice: 'Vergi Dairesi',
        taxNo: 'Vergi Numarası',
        transactionType: 'İşlem Türü',
        alimService: 'İlgilenilen Bireysel Hizmet',
        alimCity: 'Yatırım İli',
        alimDistrict: 'Yatırım İlçesi',
        alimBudget: 'Yatırım Bütçesi',
        alimReturn: 'Geri Dönüş Beklentisi',
        alimDuration: 'Yatırım Süresi',
        satimType: 'Satılık Mülk Türü',
        satimCity: 'Mülk İli',
        satimDistrict: 'Mülk İlçesi',
        satimTitle: 'Tapu Durumu',
        satimAda: 'Ada No',
        satimParsel: 'Parsel No',
        satimArea: 'Alan (m²)',
        satimPrice: 'Talep Edilen Fiyat',
        investmentType: 'Yatırım Odak Sektörü (B2B)',
        budget: 'Yatırım Bütçesi (B2B)',
        budgetRange: 'Yatırım Bütçe Aralığı (B2B)',
        location: 'Bölge Tercihi (B2B)',
        roiGoal: 'ROI (Geri Dönüş) Hedefi',
        investmentCategory: 'İlgilenilen Sektör (B2B)',
        investmentDetails: 'Yatırım Detayları & Notlar',
        message: 'İletişim Mesajı'
    };

    // Değer biçimlendirici
    const formatValue = (key, value) => {
        if (key === 'transactionType') {
            return value === 'satim' ? 'Satım (Mülk Satışı)' : 'Alım (Yatırım Arayışı)';
        }
        if (key === 'satimType') {
            const types = { konut: 'Konut (Daire)', villa: 'Lüks Villa', arsa: 'Arsa/Arazi', ticari: 'Ticari Mülk', sanayi: 'Sanayi Tesisi', otel: 'Otel/Turistik Tesis' };
            return types[value] || value;
        }
        if (key === 'investmentCategory' || key === 'investmentType') {
            const cats = { sanayi: 'Sanayi & Lojistik Depo', turizm: 'Turizm & Otel Yatırımları', franchise: 'Franchise & Marka Bayiliği', proje: 'Proje & Kentsel Geliştirme', diger: 'Diğer Ticari' };
            return cats[value] || value;
        }
        return value;
    };

    // Haritalanan alanları sırasıyla yazdır
    Object.keys(labelMapping).forEach(key => {
        if (data[key] !== undefined && data[key] !== null && data[key] !== '') {
            const label = labelMapping[key];
            const value = formatValue(key, data[key]);
            
            // Başlık bölümleri ekleme
            if (key === 'alimService' || key === 'satimType' || key === 'investmentType' || key === 'companyName') {
                tableRows += `<tr><td colspan="2" class="section-divider">${
                    key === 'companyName' ? 'Kurumsal Firma Bilgileri' : 
                    key === 'investmentType' || key === 'investmentCategory' ? 'Kurumsal Yatırım Detayları' : 'Yatırım Detayları'
                }</td></tr>`;
            }
            
            tableRows += `<tr><td class="label">${label}</td><td class="value">${value}</td></tr>`;
        }
    });

    // Haritalanmayan diğer alanları da ekle
    Object.keys(data).forEach(key => {
        if (!labelMapping[key] && data[key] !== undefined && data[key] !== null && data[key] !== '' && typeof data[key] !== 'object') {
            tableRows += `<tr><td class="label">${key}</td><td class="value">${data[key]}</td></tr>`;
        }
    });

    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <style>
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #F9F8F3; color: #2A3439; margin: 0; padding: 20px; }
            .container { max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.05); margin: 0 auto; border: 1px solid rgba(11, 59, 36, 0.08); }
            .header { background-color: #0B3B24; color: #ffffff; padding: 30px; text-align: center; }
            .header h1 { margin: 0; font-size: 24px; font-weight: normal; letter-spacing: 2px; font-family: Georgia, serif; }
            .header p { margin: 5px 0 0 0; color: #C5A880; font-size: 11px; letter-spacing: 2px; font-weight: bold; }
            .content { padding: 40px 30px; }
            .section-title { font-size: 16px; font-weight: bold; color: #0B3B24; border-bottom: 2px solid #C5A880; padding-bottom: 8px; margin-bottom: 24px; text-transform: uppercase; letter-spacing: 1px; }
            .info-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
            .info-table td { padding: 14px 10px; border-bottom: 1px solid #F0EFEA; font-size: 14px; vertical-align: top; }
            .info-table tr:last-child td { border-bottom: none; }
            .info-table td.label { font-weight: 600; color: #6E7A81; width: 35%; }
            .info-table td.value { color: #2A3439; }
            .section-divider { background-color: #F4F3EF; font-weight: bold; color: #0B3B24; font-size: 13px; letter-spacing: 1px; text-transform: uppercase; padding: 10px !important; border-bottom: none !important; }
            .footer { background-color: #072517; color: rgba(255,255,255,0.4); text-align: center; padding: 20px; font-size: 11px; letter-spacing: 0.5px; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>VESTA GLOBAL</h1>
                <p>YATIRIM & GAYRİMENKUL</p>
            </div>
            <div class="content">
                <div class="section-title">${subject}</div>
                <table class="info-table">
                    ${tableRows}
                </table>
            </div>
            <div class="footer">
                Bu e-posta Vesta Global web sitesi form sistemi aracılığıyla otomatik olarak gönderilmiştir.
            </div>
        </div>
    </body>
    </html>
    `;
};

// E-posta Gönderme API Rotası
app.post('/api/send-email', async (req, res) => {
    const { name, email, phone, subject, rawData } = req.body;

    // Talebi veri deposuna ekle (B2B veya B2C olarak)
    const isCorp = subject.includes("Kurumsal") || subject.includes("B2B");
    const newLead = {
        id: Date.now().toString(),
        type: isCorp ? "Kurumsal" : "Bireysel",
        name: name || rawData.companyName || rawData.fullName || "-",
        email: email || rawData.email || "-",
        phone: phone || rawData.phone || "-",
        subject: subject,
        date: new Date().toLocaleString('tr-TR'),
        details: rawData
    };
    leads.unshift(newLead);
    console.log(`Yeni Lead Eklendi (${newLead.type}):`, newLead.name);

    // Resend API Key ve Alıcı kontrolü
    if (!process.env.RESEND_API_KEY || process.env.RESEND_API_KEY.includes("your_resend_api_key")) {
        console.warn("Resend API Key (.env) yapılandırılmamış. Gönderilemeyen form verileri:", rawData);
        return res.status(200).json({ 
            success: true, 
            message: "Simulated success because RESEND_API_KEY is not configured on server." 
        });
    }

    const toEmail = process.env.TO_EMAIL || 'your_email@example.com';
    const htmlContent = buildHtmlEmail(subject, rawData);

    try {
        const { data, error } = await resend.emails.send({
            from: 'Vesta Global Form Sistemi <onboarding@resend.dev>',
            to: [toEmail],
            subject: subject,
            html: htmlContent,
            reply_to: email 
        });

        if (error) {
            console.error("Resend API Gönderim Hatası:", error);
            return res.status(500).json({ success: false, error: error.message });
        }

        console.log("Resend E-posta Gönderildi. ID:", data.id);
        return res.status(200).json({ success: true, id: data.id });

    } catch (err) {
        console.error("Beklenmeyen Hata:", err);
        return res.status(500).json({ success: false, error: err.message });
    }
});

// API yanıtlarında şifre alanını asla dışarı sızdırma
const sanitizeMember = (m) => { const { password, ...safe } = m; return safe; };
const sanitizeOffice = (o) => { const { password, ...safe } = o; return safe; };

// Gelen Talepleri Listeleme API Rotası (B2B Dashboard için)
app.get('/api/leads', requireAuth(), (req, res) => {
    return res.status(200).json({ success: true, leads });
});

// Üye Kayıt Rotaları
app.post('/api/members/register', (req, res) => {
    const { name, email, password, phone } = req.body;

    if (!name || !email || !password || !phone) {
        return res.status(400).json({ success: false, error: "Lütfen tüm üyelik alanlarını doldurunuz." });
    }

    const emailExists = members.some(m => m.email.toLowerCase() === email.toLowerCase());
    if (emailExists) {
        return res.status(400).json({ success: false, error: "Bu e-posta adresi zaten kayıtlıdır." });
    }

    const newMember = {
        id: (members.length + 1).toString(),
        name,
        email,
        password: bcrypt.hashSync(password, 10),
        phone,
        lastActive: new Date().toLocaleString('tr-TR')
    };

    members.push(newMember);
    console.log(`Yeni Üye Kaydedildi: ${newMember.name} (${newMember.email})`);
    return res.status(200).json({
        success: true,
        token: signToken({ role: 'member', memberId: newMember.id, email: newMember.email }),
        member: { id: newMember.id, name: newMember.name, email: newMember.email, phone: newMember.phone }
    });
});

app.post('/api/members/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ success: false, error: "Lütfen e-posta ve şifrenizi giriniz." });
    }

    const member = members.find(m => m.email.toLowerCase() === email.toLowerCase());
    if (!member || !bcrypt.compareSync(password, member.password || '')) {
        return res.status(400).json({ success: false, error: "Hatalı e-posta veya şifre!" });
    }

    // Son aktiflik tarihini güncelle
    member.lastActive = new Date().toLocaleString('tr-TR');
    console.log(`Üye Girişi Başarılı: ${member.name}. Son aktiflik güncellendi.`);
    return res.status(200).json({
        success: true,
        token: signToken({ role: 'member', memberId: member.id, email: member.email }),
        member: { id: member.id, name: member.name, email: member.email, phone: member.phone }
    });
});

app.post('/api/members/login-key', (req, res) => {
    const { key } = req.body;

    if (!key) {
        return res.status(400).json({ success: false, error: "Lütfen erişim kodunu giriniz." });
    }

    if (key === 'VESTA-INVESTOR-2026') {
        const member = members[0];
        member.lastActive = new Date().toLocaleString('tr-TR');
        console.log(`Üye Girişi (Erişim Kodu ile) Başarılı: ${member.name}. Son aktiflik güncellendi.`);
        return res.status(200).json({
            success: true,
            token: signToken({ role: 'member', memberId: member.id, email: member.email }),
            member: { id: member.id, name: member.name, email: member.email, phone: member.phone }
        });
    } else {
        return res.status(400).json({ success: false, error: "Hatalı Yatırımcı Erişim Kodu!" });
    }
});

app.get('/api/members', requireAuth('admin', 'office'), (req, res) => {
    const { officeId, officeName } = req.query;
    let filteredMembers = members;
    if (officeId) {
        filteredMembers = filteredMembers.filter(m => m.assignedOfficeId === officeId.toString());
    } else if (officeName) {
        filteredMembers = filteredMembers.filter(m => m.assignedOfficeName === officeName);
    }
    return res.status(200).json({ success: true, members: filteredMembers.map(sanitizeMember) });
});

app.get('/api/members/profile', requireAuth('member', 'admin'), (req, res) => {
    const { email } = req.query;
    if (!email) {
        return res.status(400).json({ success: false, error: "Email parametresi zorunludur." });
    }
    const member = members.find(m => m.email.toLowerCase() === email.toLowerCase());
    if (!member) {
        return res.status(404).json({ success: false, error: "Üye bulunamadı." });
    }
    return res.status(200).json({ success: true, member: sanitizeMember(member) });
});

// Yatırımcı profil bilgilerini güncelle
app.post('/api/members/profile/update', requireAuth('member'), (req, res) => {
    const { email, profileData } = req.body;
    if (!email || !profileData) {
        return res.status(400).json({ success: false, error: "Email ve profileData zorunludur." });
    }
    const member = members.find(m => m.email.toLowerCase() === email.toLowerCase());
    if (!member) {
        return res.status(404).json({ success: false, error: "Üye bulunamadı." });
    }
    
    // Profil alanlarını güncelle
    member.profile = {
        identityNumber: profileData.identityNumber || "",
        birthDate: profileData.birthDate || "",
        address: profileData.address || "",
        budget: profileData.budget || "",
        propertyTypes: profileData.propertyTypes || [],
        regions: profileData.regions || "",
        purpose: profileData.purpose || "",
        titleType: profileData.titleType || "individual",
        companyTaxOffice: profileData.companyTaxOffice || "",
        companyTaxNumber: profileData.companyTaxNumber || "",
        powerOfAttorney: profileData.powerOfAttorney || "no",
        bankName: profileData.bankName || "",
        bankIban: profileData.bankIban || ""
    };
    
    // Ana üye alanlarını da güncelle
    if (profileData.phone) member.phone = profileData.phone;
    if (profileData.name) member.name = profileData.name;

    console.log(`[PROFILE-UPDATE] Member profile updated for: ${member.email}`);
    return res.status(200).json({ success: true, member: sanitizeMember(member) });
});


app.post('/api/members/assign', requireAuth('admin'), (req, res) => {
    const { memberId, officeId } = req.body;
    if (!memberId) {
        return res.status(400).json({ success: false, error: "memberId parametresi zorunludur." });
    }
    const member = members.find(m => m.id === memberId.toString());
    if (!member) {
        return res.status(404).json({ success: false, error: "Yatırımcı bulunamadı." });
    }
    
    if (!officeId) {
        member.assignedOfficeId = null;
        member.assignedOfficeName = null;
    } else {
        const office = offices.find(o => o.id === officeId.toString());
        if (!office) {
            return res.status(404).json({ success: false, error: "Ofis bulunamadı." });
        }
        member.assignedOfficeId = office.id;
        member.assignedOfficeName = office.name;
    }
    
    console.log(`Yatırımcı Ataması Başarılı: ${member.name} -> ${member.assignedOfficeName || 'Atanmadı'}`);
    return res.status(200).json({ success: true, member: sanitizeMember(member) });
});

app.post('/api/members/assign-advisor', requireAuth('admin', 'office'), (req, res) => {
    const { memberId, employeeId } = req.body;
    if (!memberId) {
        return res.status(400).json({ success: false, error: "memberId gereklidir." });
    }
    const member = members.find(m => m.id === memberId.toString());
    if (!member) {
        return res.status(404).json({ success: false, error: "Yatırımcı bulunamadı." });
    }

    if (!employeeId) {
        member.assignedEmployeeId = null;
        member.assignedEmployeeName = null;
    } else {
        // Find employee inside the member's assigned office
        if (!member.assignedOfficeId) {
            return res.status(400).json({ success: false, error: "Bu yatırımcı henüz bir ofise atanmamış." });
        }
        const office = offices.find(o => String(o.id) === String(member.assignedOfficeId));
        if (!office || !office.employees) {
            return res.status(404).json({ success: false, error: "Ofis veya çalışanları bulunamadı." });
        }
        const employee = office.employees.find(e => String(e.id) === String(employeeId));
        if (!employee) {
            return res.status(404).json({ success: false, error: "Danışman bulunamadı." });
        }
        member.assignedEmployeeId = employee.id;
        member.assignedEmployeeName = employee.name;
    }

    console.log(`Yatırımcı Danışman Ataması Başarılı: ${member.name} -> ${member.assignedEmployeeName || 'Atanmadı'}`);
    return res.status(200).json({ success: true, member: sanitizeMember(member) });
});

app.get('/api/offices', requireAuth('admin', 'office'), (req, res) => {
    return res.status(200).json({ success: true, offices: offices.map(sanitizeOffice) });
});

app.post('/api/offices/:id/generate-code', requireAuth('admin'), (req, res) => {
    const office = offices.find(o => o.id === req.params.id.toString());
    if (!office) {
        return res.status(404).json({ success: false, error: "Ofis bulunamadı." });
    }
    
    // Convert Turkish characters and clean up the name
    const cleanName = office.name.toUpperCase()
        .replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ş/g, 'S').replace(/İ/g, 'I').replace(/Ö/g, 'O').replace(/Ç/g, 'C')
        .replace(/[^A-Z0-9\s]/g, '')
        .replace(/\s+/g, '-')
        .split('-')[0];
        
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const newCode = `VESTA-${cleanName}-${randomNum}`;
    office.code = newCode;
    console.log(`Yeni B2B Ofis Kodu Üretildi: ${office.name} -> ${office.code}`);
    return res.status(200).json({ success: true, code: office.code });
});
app.post('/api/offices/register', requireAuth('admin'), (req, res) => {
    const { name, email, phone, region, status } = req.body;
    if (!name || !email || !phone || !region) {
        return res.status(400).json({ success: false, error: "Lütfen tüm zorunlu alanları doldurunuz." });
    }
    
    const emailExists = offices.some(o => o.email.toLowerCase() === email.toLowerCase());
    if (emailExists) {
        return res.status(400).json({ success: false, error: "Bu e-posta adresiyle kayıtlı bir ofis zaten bulunmaktadır." });
    }
    
    // Generate code from office name initials
    const cleanName = name.toUpperCase()
        .replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ş/g, 'S').replace(/İ/g, 'I').replace(/Ö/g, 'O').replace(/Ç/g, 'C')
        .replace(/[^A-Z0-9\s]/g, '')
        .replace(/\s+/g, '-')
        .split('-')[0];
        
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const code = `VESTA-${cleanName}-${randomNum}`;
    
    const newOffice = {
        id: (offices.length + 1).toString(),
        name,
        email,
        phone,
        region,
        status: status || "Vesta Partner",
        code,
        lastActive: "-"
    };
    
    offices.push(newOffice);
    console.log(`Yeni B2B Emlak Ofisi Eklendi: ${newOffice.name} (Kod: ${newOffice.code})`);
    return res.status(201).json({ success: true, office: newOffice });
});

app.post('/api/offices/update', requireAuth('admin'), (req, res) => {
    const { id, name, email, phone, region, status } = req.body;
    if (!id || !name || !email || !phone || !region || !status) {
        return res.status(400).json({ success: false, error: "Lütfen tüm alanları doldurunuz." });
    }

    const office = offices.find(o => o.id === id.toString());
    if (!office) {
        return res.status(404).json({ success: false, error: "Ofis bulunamadı." });
    }

    const emailExists = offices.some(o => o.email.toLowerCase() === email.toLowerCase() && o.id !== id.toString());
    if (emailExists) {
        return res.status(400).json({ success: false, error: "Bu e-posta adresiyle kayıtlı başka bir ofis zaten bulunmaktadır." });
    }

    const nameChanged = office.name !== name;

    // Update office info
    office.name = name;
    office.email = email;
    office.phone = phone;
    office.region = region;
    office.status = status;

    // If name changed, update assignedOfficeName for all assigned members
    if (nameChanged) {
        members.forEach(m => {
            if (m.assignedOfficeId === id.toString()) {
                m.assignedOfficeName = name;
            }
        });
    }

    console.log(`B2B Emlak Ofisi Güncellendi: ${office.name} (ID: ${office.id})`);
    return res.status(200).json({ success: true, office: sanitizeOffice(office) });
});

function getOfficeLimit(status) {
    const s = (status || "").toLowerCase();
    if (s.includes("bronz")) return 3;
    if (s.includes("silver")) return 5;
    if (s.includes("gold")) return 10;
    if (s.includes("platinum")) return 20;
    if (s.includes("diamond")) return 50;
    return 3; // Default limit
}

app.get('/api/offices/profile', requireAuth('admin', 'office'), (req, res) => {
    const { name } = req.query;
    if (!name) {
        return res.status(400).json({ success: false, error: "Ofis ismi gereklidir." });
    }
    const office = offices.find(o => o.name.toLowerCase() === name.toLowerCase());
    if (!office) {
        return res.status(404).json({ success: false, error: "Ofis bulunamadı." });
    }
    return res.status(200).json({ 
        success: true, 
        office: { 
            id: office.id,
            name: office.name, 
            status: office.status,
            limit: getOfficeLimit(office.status),
            count: (office.employees || []).length,
            employees: office.employees || []
        } 
    });
});

app.post('/api/offices/add-employee', requireAuth('admin', 'office'), (req, res) => {
    const { officeName, name, email, role } = req.body;
    if (!officeName || !name || !email || !role) {
        return res.status(400).json({ success: false, error: "Lütfen tüm alanları doldurunuz." });
    }
    
    const office = offices.find(o => o.name.toLowerCase() === officeName.toLowerCase());
    if (!office) {
        return res.status(404).json({ success: false, error: "Ofis bulunamadı." });
    }
    
    if (!office.employees) {
        office.employees = [];
    }
    
    const limit = getOfficeLimit(office.status);
    if (office.employees.length >= limit) {
        return res.status(400).json({ 
            success: false, 
            error: `Ofisinizin çalışan limiti dolmuştur (${office.employees.length} / ${limit}). Üst pakete geçmek için Vesta Global ile iletişime geçiniz.` 
        });
    }
    
    const emailExists = office.employees.some(e => e.email.toLowerCase() === email.toLowerCase());
    if (emailExists) {
        return res.status(400).json({ success: false, error: "Bu e-posta adresiyle kayıtlı bir çalışan zaten bulunmaktadır." });
    }

    // Generate unique code for employee
    const cleanOffice = office.name.toUpperCase()
        .replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ş/g, 'S').replace(/İ/g, 'I').replace(/Ö/g, 'O').replace(/Ç/g, 'C')
        .replace(/[^A-Z0-9\s]/g, '')
        .replace(/\s+/g, '-')
        .split('-')[0];
        
    const cleanEmp = name.toUpperCase()
        .replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ş/g, 'S').replace(/İ/g, 'I').replace(/Ö/g, 'O').replace(/Ç/g, 'C')
        .replace(/[^A-Z0-9\s]/g, '')
        .replace(/\s+/g, '-')
        .split('-')[0];
        
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const code = `VESTA-${cleanOffice}-${cleanEmp}-${randomNum}`;
    
    const newEmp = {
        id: `${office.id}-${office.employees.length + 1}`,
        name,
        email,
        role,
        code,
        lastActive: "-"
    };
    
    office.employees.push(newEmp);
    console.log(`Yeni B2B Çalışan Eklendi: ${newEmp.name} (Kod: ${newEmp.code})`);
    return res.status(201).json({ success: true, employee: newEmp });
});

app.post('/api/b2b/login', (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        return res.status(400).json({ success: false, error: "Lütfen e-posta ve şifrenizi giriniz." });
    }

    if (email === 'admin@vestaglobal.com' && password === 'vesta2026') {
        console.log("B2B Giriş Başarılı: Admin");
        return res.status(200).json({ success: true, role: 'admin', token: signToken({ role: 'admin' }) });
    }

    const officeByEmail = offices.find(o => o.email.toLowerCase() === email.toLowerCase());
    const office = officeByEmail && bcrypt.compareSync(password, officeByEmail.password || '') ? officeByEmail : null;
    if (office) {
        office.lastActive = new Date().toLocaleString('tr-TR');
        console.log(`B2B Ofis Girişi (Sahip) Başarılı: ${office.name}.`);
        return res.status(200).json({
            success: true,
            role: 'agency',
            token: signToken({ role: 'office', officeId: office.id, isOwner: true }),
            isOwner: true,
            officeId: office.id,
            officeName: office.name,
            userName: office.name + " Yetkilisi",
            userRole: office.status
        });
    }

    return res.status(400).json({ success: false, error: "Hatalı e-posta veya şifre!" });
});

app.post('/api/b2b/login-key', (req, res) => {
    const { key } = req.body;
    if (!key) {
        return res.status(400).json({ success: false, error: "Lütfen B2B erişim kodunu giriniz." });
    }

    if (key === 'VESTA-2026-B2B') {
        return res.status(200).json({ success: true, role: 'admin', token: signToken({ role: 'admin' }) });
    }

    // 1. Check if it matches an office owner code
    const office = offices.find(o => o.code && o.code.toUpperCase() === key.toUpperCase().trim());
    if (office) {
        office.lastActive = new Date().toLocaleString('tr-TR');
        console.log(`B2B Ofis Girişi (Sahip) Başarılı: ${office.name}.`);
        return res.status(200).json({
            success: true,
            role: 'agency',
            token: signToken({ role: 'office', officeId: office.id, isOwner: true }),
            isOwner: true,
            officeId: office.id,
            officeName: office.name,
            userName: office.name + " Yetkilisi",
            userRole: office.status
        });
    }

    // 2. Check if it matches an employee code
    for (const off of offices) {
        if (off.employees) {
            const emp = off.employees.find(e => e.code && e.code.toUpperCase() === key.toUpperCase().trim());
            if (emp) {
                emp.lastActive = new Date().toLocaleString('tr-TR');
                off.lastActive = new Date().toLocaleString('tr-TR');
                console.log(`B2B Ofis Girişi (Danışman) Başarılı: ${emp.name} (${off.name}).`);
                return res.status(200).json({
                    success: true,
                    role: 'agency',
                    token: signToken({ role: 'office', officeId: off.id, employeeId: emp.id, isOwner: false }),
                    isOwner: false,
                    officeId: off.id,
                    officeName: off.name,
                    userName: emp.name,
                    userRole: emp.role
                });
            }
        }
    }

    return res.status(400).json({ success: false, error: "Hatalı veya yetkisiz B2B Erişim Kodu!" });
});

// Standart Sözleşme Türleri
const STANDARD_CONTRACT_TYPES = [
    "Satış Sözleşmesi",
    "Yetki Belgesi",
    "Yer Gösterme Belgesi",
    "Kira Sözleşmesi",
    "Franchise Sözleşmesi",
    "Kat Karşılığı Sözleşmesi"
];

// Sözleşmeler — seed verisi
const contractsSeed = [
    {
        id: "CON-9852",
        title: "Emlak Yetki Belgesi Protokolü (Örnek Acente)",
        officeId: "1",
        officeName: "Altın Ortak Acente",
        type: "Yetki Belgesi",
        date: "23.06.2026",
        status: "Onay Bekliyor",
        signDate: "-",
        parameters: {
            parties: "Altın Ortak Acente & Vesta Global",
            price: "Bedel: Belirtilen Portföy Komisyonu",
            duration: "Sözleşme Süresi: 6 Ay",
            penalty: "Standart Şartlar"
        },
        content: "Onay bekleyen B2B iş ortaklığı ve yetki belgesi protokolü içeriği."
    },
    {
        id: "CON-3321",
        title: "Vesta Global Ortaklık Sözleşmesi",
        officeId: "1",
        officeName: "Altın Ortak Acente",
        type: "Franchise Sözleşmesi",
        date: "10.01.2026",
        status: "Yürürlükte",
        signDate: "10.01.2026",
        parameters: {
            parties: "Altın Ortak Acente & Vesta Global",
            price: "Komisyon Dağılımı: %70 / %30",
            duration: "Sözleşme Süresi: 12 Ay (Yenilenebilir)",
            penalty: "Standart Gizlilik ve Rekabet Cezası"
        },
        content: "Yürürlükteki B2B Franchise ve ortaklık sözleşmesi içeriği."
    },
    {
        id: "CON-9999",
        title: "Yıllık Bölge Acenteliği Protokolü (Eski)",
        officeId: "1",
        officeName: "Altın Ortak Acente",
        type: "Franchise Sözleşmesi",
        date: "15.05.2025",
        status: "Süresi Geçti",
        signDate: "15.05.2025",
        parameters: {
            parties: "Altın Ortak Acente & Vesta Global",
            price: "Bedel: Eski Dönem Yıllık Ücret",
            duration: "Geçerlilik Süresi: Süresi Geçti (12 Ay)",
            penalty: "Standart Hükümler"
        },
        content: "İşbu sözleşmenin süresi sona ermiş ve geçerliliği kalmamıştır."
    },
    {
        id: "CON-TR-201",
        title: "Standart Taşınmaz Satış Sözleşmesi",
        officeId: "all",
        officeName: "Tüm Ofisler & Danışmanlar",
        type: "Satış Sözleşmesi",
        date: "22.06.2026",
        status: "Yürürlükte",
        signDate: "22.06.2026",
        parameters: {
            parties: "Satıcı (Mülk Sahibi) & Alıcı (Yatırımcı)",
            price: "Bedel: Belirtilen Satış Tutarı • Komisyon: %2 + %2",
            duration: "Tapu Devri: Kararlaştırılan Resmi Tarih",
            penalty: "%10 Cezai Şart • 2 Katı Kaparo İadesi",
            property: "İl/İlçe: .................... / ....................\nMahalle/Köy: ....................\nAda/Parsel: .................... / ....................\nBağımsız Bölüm No: ....................\nKat/Blok: .................... / ....................\nYüzölçümü: .................... m²\nTapu Niteliği (Mesken/Ofis/Arsa): ...................."
        },
        content: `TAŞINMAZ SATIŞ VAADİ VE ARACILIK SÖZLEŞMESİ

MADDE 1: TARAFLAR
1.1. SATICI: [Satıcı Adı Soyadı / Firma Unvanı], TC/Vergi No: [Satıcı TC/Vergi No], Adres: [Satıcı Adresi], Tel: [Satıcı Telefon]
1.2. ALICI: [Alıcı Adı Soyadı / Firma Unvanı], TC/Vergi No: [Alıcı TC/Vergi No], Adres: [Alıcı Adresi], Tel: [Alıcı Telefon]
1.3. ARACI KURUM (VESTA GLOBAL): Vesta Global Gayrimenkul Yatırım A.Ş., Adres: Beşiktaş, İstanbul, Tel: +90 212 999 8877

MADDE 2: SÖZLEŞMENİN KONUSU
İşbu sözleşmenin konusu; SATICI'nın maliki bulunduğu ve aşağıda tapu detayları belirtilen gayrimenkulün ALICI'ya satışı, ALICI'nın bu gayrimenkulü satın almayı kabul etmesi ve tarafların karşılıklı hak, yükümlülük, ödeme şartları ile Aracı Kurum komisyon bedellerinin belirlenmesidir.

MADDE 3: GAYRİMENKUL TAPU DETAYLARI
[Gayrimenkul Detayları]

MADDE 4: SATIŞ BEDELİ VE ÖDEME PLANI
4.1. Toplam Satış Bedeli: [Sözleşme Bedeli] olarak kararlaştırılmıştır.
4.2. Güvence Bedeli (Kaparo): ALICI, işbu sözleşmenin imzalanmasıyla birlikte SATICI'ya sözleşmede öngörülen kaparo bedelini ödemiştir. Bu bedel toplam satış bedelinden mahsup edilecektir.
4.3. Bakiye Ödeme: Kalan bakiye tutar, tapu devir günü Tapu Müdürlüğü'nde resmi işlemler esnasında nakden veya bloke çek yöntemiyle ödenecektir.

MADDE 5: TAPU DEVRİ VE TAHLİYE ŞARTLARI
5.1. SATICI, en geç .................... tarihine kadar tapu devir işlemlerini gerçekleştirmekle yükümlüdür.
5.2. Taşınmaz, üzerinde hiçbir borç, ipotek, haciz veya kiracı bulunmaksızın boş ve temiz vaziyette tapu tescil anında ALICI'ya fiilen teslim edilecektir.

MADDE 6: HARÇ VE MASRAFLARIN PAYLAŞIMI
6.1. Tapu devir harçları (Alıcı harcı %2 ve Satıcı harcı %2) yasal mevzuat gereğince tarafların kendilerince ayrı ayrı ödenecektir.
6.2. Döner sermaye harcı, tapu tescil masrafları ve emlak vergisi ilişik kesme giderleri SATICI'ya aittir.

MADDE 7: ARACILIK HİZMET BEDELİ (KOMİSYON)
7.1. Taşınmaz Ticareti Hakkında Yönetmelik uyarınca, SATICI satış bedelinin %2 + KDV'sini, ALICI ise satış bedelinin %2 + KDV'sini Aracı Kurum'a (Vesta Global ve yetkili iş ortağı acenteye) hizmet bedeli olarak ödeyecektir.
7.2. Hizmet bedeli tapu devir tescil anında muaccel olur ve nakden ödenir.

MADDE 8: CAYMA HAKKI VE CEZAİ ŞARTLAR
8.1. SATICI haklı bir neden olmaksızın satıştan vazgeçerse, ALICI'dan aldığı güvence bedelini iki kat (2x) olarak derhal iade etmeyi ve satış bedelinin %10'u tutarında cezai şart ödemeyi kabul eder.
8.2. ALICI haklı bir neden olmaksızın satın almaktan vazgeçerse, ödediği güvence bedeli SATICI'ya irat kaydedilir ve ayrıca satış bedelinin %10'u tutarında cezai şart ödemekle yükümlü olur.

MADDE 9: TEBLİGAT ADRESLERİ
Tarafların 1. maddede belirttikleri adresler yasal tebligat adresleri olup, adres değişiklikleri 3 gün içinde yazılı olarak karşı tarafa bildirilmediği sürece bu adreslere yapılacak tebligatlar geçerli sayılacaktır.

MADDE 10: YETKİLİ MAHKEME
İşbu sözleşmenin uygulanmasından ve yorumlanmasından doğacak her türlü uyuşmazlığın çözümünde İstanbul Mahkemeleri ve İcra Daireleri yetkilidir.`
    },
    {
        id: "CON-TR-202",
        title: "Taşınmaz Pazarlama ve Satış Yetki Belgesi",
        officeId: "all",
        officeName: "Tüm Ofisler & Danışmanlar",
        type: "Yetki Belgesi",
        date: "22.06.2026",
        status: "Yürürlükte",
        signDate: "22.06.2026",
        parameters: {
            parties: "Mülk Sahibi & Vesta Global Yetkili Temsilcisi",
            price: "Pazarlama Değeri: Belirtilen Bedel • Komisyon: %2 + KDV",
            duration: "Sözleşme Süresi: Karşılıklı Belirlenen Ay (Örn: 6 Ay)",
            penalty: "Tek Yetki İhlalinde Hak Kazanılan Toplam Komisyon",
            property: "İl/İlçe: .................... / ....................\nMahalle/Köy: ....................\nAda/Parsel: .................... / ....................\nNet/Brüt Kullanım Alanı: .................... m²\nHedeflenen Satış / Kiralama Bedeli: .................... TL"
        },
        content: `TAŞINMAZ PAZARLAMA VE SATIŞ YETKİ BELGESİ

MADDE 1: TARAFLAR
1.1. MÜLK SAHİBİ (İŞ SAHİBİ): [Mülk Sahibi Adı Soyadı / Unvanı], TC/Vergi No: [TC/Vergi No], Adres: [Tebligat Adresi], Tel: [Telefon]
1.2. YETKİLİ ARACI KURUM: Vesta Global Gayrimenkul Yatırım A.Ş. (ve bağlı yetkili B2B ortak acentesi/danışmanı), Adres: Beşiktaş, İstanbul

MADDE 2: YETKİLENDİRMENİN KONUSU VE KAPSAMI
Mülk Sahibi, mülkiyetinde ve tasarrufunda bulunan aşağıda kayıtlı taşınmazın satılması / kiralanması amacıyla Yetkili Aracı Kurum'u tek yetkili pazarlama kuruluşu olarak tayin etmiştir. Yetkili Aracı Kurum, taşınmazın pazarlanması, müşteri bulunması ve sunum süreçlerinde tam yetkilidir.

MADDE 3: GAYRİMENKUL DETAYLARI VE PAZARLAMA DEĞERİ
[Gayrimenkul Detayları]

MADDE 4: SÖZLEŞMENİN SÜRESİ
4.1. İşbu pazarlama yetki belgesi, taraflarca imzalandığı tarihten itibaren .................... ay süreyle geçerlidir.
4.2. Süre bitiminden en az 15 gün önce taraflarca yazılı fesih ihbarı yapılmadığı takdirde, işbu sözleşme aynı süreyle ve aynı koşullarla kendiliğinden uzamış sayılır.

MADDE 5: HİZMET BEDELİ VE ÖDEME KOŞULLARI
5.1. Taşınmazın satışı durumunda hizmet bedeli, gerçekleşen satış bedelinin %2 + KDV'si tutarındadır.
5.2. Taşınmazın kiralanması durumunda hizmet bedeli, bir yıllık toplam kira bedelinin %10 + KDV'si veya bir aylık kira bedeli + KDV tutarındadır.
5.3. Hizmet bedeli tapu devri esnasında veya kira kontratının taraflarca imzalanması anında muaccel olur ve nakden ödenir.

MADDE 6: YETKİLİ ARACI KURUMUN YÜKÜMLÜLÜKLERİ
6.1. Yetkili Aracı Kurum, taşınmazı Vesta Global kurumsal web portallarında, B2B acente ağında, uluslararası ilan kanallarında pazarlamayı ve alıcı adayları ile müzakere süreçlerini profesyonelce yürütmeyi taahhüt eder.
6.2. Alıcı adaylarına yapılacak gösterimlerde "Yer Gösterme Belgesi" düzenleyerek kayıt tutacaktır.

MADDE 7: MÜLK SAHİBİNİN YÜKÜMLÜLÜKLERİ
7.1. Mülk Sahibi, yetki süresi boyunca taşınmazı kendisi veya Vesta Global dışındaki başka bir aracı vasıtasıyla satmayacağını/kiralamayacağını kabul eder.
7.2. Yetki süresince taşınmazın başka kanallardan veya sahibinden satılması halinde dahi sözleşmede kararlaştırılan hizmet bedeli Yetkili Aracı Kurum'a eksiksiz ödenecektir.

MADDE 8: CEZAİ ŞART
Mülk Sahibi'nin işbu sözleşmenin 7. maddesindeki tek yetkililik kuralını ihlal etmesi durumunda, Yetkili Aracı Kurum'un hak ettiği toplam komisyon bedelini (%2 satıcı + %2 alıcı olmak üzere %4 + KDV) cezai şart olarak ödemeyi kabul ve taahhüt eder.

MADDE 9: YETKİLİ MAHKEME
İşbu sözleşmenin uygulanmasından doğan uyuşmazlıklarda İstanbul Mahkemeleri ve İcra Daireleri yetkilidir.`
    },
    {
        id: "CON-TR-203",
        title: "Standart Taşınmaz Yer Gösterme Belgesi",
        officeId: "all",
        officeName: "Tüm Ofisler & Danışmanlar",
        type: "Yer Gösterme Belgesi",
        date: "22.06.2026",
        status: "Yürürlükte",
        signDate: "22.06.2026",
        parameters: {
            parties: "Vesta Gayrimenkul Danışmanı & Alıcı Adayı",
            price: "Yer Gösterme Ücretsiz • Komisyon Oranı: %2 + KDV",
            duration: "Hukuki Geçerlilik Süresi: Gösterimden İtibaren 2 Yıl",
            penalty: "Aracıyı Devre Dışı Bırakma Halinde Toplam Komisyonun 2 Katı",
            property: "1. Taşınmaz Adresi/Tapu: ................................................................ Gösterim Tarihi: ....................\n2. Taşınmaz Adresi/Tapu: ................................................................ Gösterim Tarihi: ....................\n3. Taşınmaz Adresi/Tapu: ................................................................ Gösterim Tarihi: ...................."
        },
        content: `TAŞINMAZ YER GÖSTERME SÖZLEŞMESİ

MADDE 1: TARAFLAR
1.1. YETKİLİ DANIŞMAN/ACENTE: Vesta Global Gayrimenkul Yatırım A.Ş. adına [Danışman Adı Soyadı]
1.2. ALICI ADAYI (MÜŞTERİ): [Alıcı Adayı Adı Soyadı / Firma Unvanı], TC/Vergi No: [TC/Vergi No], Adres: [Tebligat Adresi], Tel: [Telefon]

MADDE 2: SÖZLEŞMENİN AMACI VE YASAL DAYANAĞI
İşbu sözleşme, Taşınmaz Ticareti Hakkında Yönetmelik Madde 19 uyarınca, Yetkili Danışman tarafından Alıcı Adayına fiziki veya dijital ortamda gezdirilerek gösterilen taşınmazların kayıt altına alınması ve tarafların hak ve komisyon yükümlülüklerinin belirlenmesi amacıyla düzenlenmiştir.

MADDE 3: GÖSTERİLEN TAŞINMAZLARIN LİSTESİ
Aşağıda tapu ve adres bilgileri belirtilen taşınmazlar Alıcı Adayı'na Yetkili Danışman tarafından gösterilmiştir:
[Gayrimenkul Detayları]

MADDE 4: ALICI ADAYININ TAAHHÜTLERİ
Alıcı Adayı, Yetkili Danışman tarafından kendisine gösterilen gayrimenkulleri, Yetkili Danışmanı devre dışı bırakarak doğrudan doğruya mülk sahibinden veya başka bir aracı vasıtasıyla satın alamaz ya da kiralayamaz. Bu kural Alıcı Adayı'nın birinci derece yakınlarını, ortaklarını veya şirketi adına yapılan alımları da kapsar.

MADDE 5: CEZAİ ŞARTLAR VE KOMİSYON YÜKÜMLÜLÜKLERİ
5.1. Alıcı Adayının, yukarıdaki 4. maddeye aykırı davranarak gösterilen gayrimenkulü doğrudan veya dolaylı olarak edinmesi/kiralaması durumunda, Yetkili Danışmana, doğacak olan yasal hizmet bedelinin (%2 alıcı + %2 satıcı olmak üzere toplamda %4 + KDV) iki katı (2x) tutarında cezai şartı nakden ve defaten ödemeyi kabul, beyan ve taahhüt eder.
5.2. Alıcı Adayı, mülkün satın alınması durumunda ayrıca %2 + KDV hizmet bedeli ödemekle mükelleftir.

MADDE 6: SÖZLEŞMENİN SÜRESİ
İşbu yer gösterme belgesi, yukarıda belirtilen gösterim tarihlerinden itibaren 2 (iki) yıl süreyle yasal ve hukuki geçerliliğe sahiptir.

MADDE 7: UYUŞMAZLIKLARIN ÇÖZÜMÜ
İşbu sözleşmenin uygulanmasından doğan uyuşmazlıklarda İstanbul Mahkemeleri ve İcra Daireleri yetkilidir.`
    },
    {
        id: "CON-TR-204",
        title: "Standart Konut ve İşyeri Kira Sözleşmesi",
        officeId: "all",
        officeName: "Tüm Ofisler & Danışmanlar",
        type: "Kira Sözleşmesi",
        date: "22.06.2026",
        status: "Yürürlükte",
        signDate: "22.06.2026",
        parameters: {
            parties: "Kiraya Veren (Mal Sahibi) & Kiracı",
            price: "Bedel: Belirtilen Aylık Kira • Depozito: Maksimum 3 Aylık",
            duration: "Kira Süresi: 1 Yıl (TÜFE Oranında Yenilemeli)",
            penalty: "Kira Gecikmesinde Yasal Temerrüt Faizi ve Tahliye Sebebi",
            property: "Taşınmazın Adresi: ........................................................................................\nNitelik / Cinsi (Konut/Ofis/Dükkan): ....................\nTapu Detayları (Ada/Parsel/Daire No): .................... / .................... / ...................."
        },
        content: `KONUT VE İŞYERİ KİRA SÖZLEŞMESİ

MADDE 1: TARAFLAR
1.1. KİRAYA VEREN: [Kiraya Veren Adı Soyadı / Firma Unvanı], TC/Vergi No: [TC/Vergi No], Adres: [Adres], Tel: [Telefon]
1.2. KİRACI: [Kiracı Adı Soyadı / Firma Unvanı], TC/Vergi No: [TC/Vergi No], Adres: [Adres], Tel: [Telefon]
1.3. ARACI: Vesta Global Gayrimenkul Yatırım A.Ş.

MADDE 2: KİRALANAN TAŞINMAZ BİLGİLERİ
[Gayrimenkul Detayları]

MADDE 3: KİRALAMA KOŞULLARI VE KİRA BEDELİ
3.1. Kira Süresi: İşbu sözleşme imza tarihinden itibaren [Sözleşme Süresi] geçerlidir.
3.2. Kira Bedeli: Aylık net kira bedeli [Sözleşme Bedeli]'dir. Kira, her ayın en geç 5. günü Kiraya Verenin belirtilen IBAN hesabına açıklama kısmına "Kira Ödemesi" yazılarak yatırılacaktır.
3.3. Artış Oranı: Kira süresi bitiminde sözleşmenin yenilenmesi halinde, yeni kira bedeli bir önceki yılın TÜFE 12 aylık ortalama değişim oranından az olmamak üzere yasal sınır limitinde belirlenecektir.
3.4. Depozito (Güvence Bedeli): Kiracı, taşınmazdaki demirbaşların korunması ve borçsuz teslim güvencesi olarak Kiraya Verene sözleşme tarihinde [Cezai Şartlar] depozito bedeli olarak ödemiştir.

MADDE 4: TARAFLARIN BORÇ VE YÜKÜMLÜLÜKLERİ
4.1. Kiracı, taşınmazı kısmen veya tamamen alt kiraya veremez, başkasına devredemez veya ortak alamaz.
4.2. Taşınmazın çevre temizlik vergisi, site/bina aidatları ve tüm abonelik giderleri (elektrik, su, doğalgaz vb.) Kiracı'ya aittir.
4.3. Kiracı, kiralama süresi sonunda taşınmazı teslim aldığı tarihteki temizlikte ve boyalı vaziyette geri teslim etmekle yükümlüdür.

MADDE 5: SÖZLEŞMENİN FESHİ VE TAHLİYE HÜKÜMLERİ
5.1. Kiracı kira bedelini zamanında ödemezse Kiraya Veren yasal süreli ihtarname göndererek tahliye davası açma hakkına sahiptir.
5.2. Kiracı tahliye taahhütnamesi hükümleri doğrultusunda sözleşme sonunda taşınmazı boşaltmayı kabul eder.

MADDE 6: YETKİLİ MAHKEME
Anlaşmazlıklarda İstanbul Mahkemeleri ve İcra Daireleri yetkilidir.`
    },
    {
        id: "CON-TR-205",
        title: "Vesta Global B2B Franchise Sözleşmesi",
        officeId: "all",
        officeName: "Tüm Ofisler & Danışmanlar",
        type: "Franchise Sözleşmesi",
        date: "22.06.2026",
        status: "Yürürlükte",
        signDate: "22.06.2026",
        parameters: {
            parties: "Vesta Global (Franchisor) & Acente Ortağı (Franchisee)",
            price: "Giriş Bedeli + %5 Aylık Royalty Payı",
            duration: "Sözleşme Geçerlilik Süresi: 5 Yıl",
            penalty: "Marka ve Bölge İhlalinde 50.000 USD Cezai Şart",
            property: "Franchisee'nin yetkilendirildiği özel faaliyet alanı .................... sınırlarıdır."
        },
        content: `B2B FRANCHISE VE MARKA LİSANS SÖZLEŞMESİ

MADDE 1: TARAFLAR
1.1. FRANCHISOR (İMTİYAZ VEREN): Vesta Global Gayrimenkul Yatırım A.Ş., Adres: Beşiktaş, İstanbul
1.2. FRANCHISEE (İMTİYAZ ALAN): [Acente / Ofis Adı Soyadı / Unvanı], Adres: [Acente Adresi], Vergi Dairesi/No: [Vergi Dairesi/No]

MADDE 2: SÖZLEŞMENİN KONUSU
İşbu sözleşmenin konusu; Franchisor'a ait tescilli "Vesta Global" markasının, kurumsal kimliğinin, know-how birikiminin, B2B acente portal yazılımının ve iş modellerinin, Franchisee tarafından belirlenen özel coğrafi bölge sınırları içerisinde gayrimenkul pazarlama faaliyetlerinde kullanım haklarının lisanslanmasıdır.

MADDE 3: FAALİYET ALANI VE BÖLGE MÜNHASIRLIĞI
[Gayrimenkul Detayları]

MADDE 4: GİRİŞ VE ROYALTY (LİSANS) BEDELLERİ
4.1. Franchise Giriş Bedeli: Sözleşmenin imzası anında [Sözleşme Bedeli] tek seferlik franchise giriş bedeli ödenmiştir.
4.2. Royalty Bedeli (Lisans Payı): Franchisee, her ay elde ettiği brüt komisyon/hizmet gelirinin %5'i + KDV oranındaki bedeli takip eden ayın 5. gününe kadar Franchisor banka hesabına ödeyecektir.
4.3. Reklam Katılım Payı: Franchisee, genel marka pazarlama faaliyetleri kapsamında her ay sabit [Cezai Şartlar] reklam katılım bedeli ödemeyi kabul eder.

MADDE 5: EĞİTİM, STANDARTLAR VE DENETİM
Franchisee, Vesta Global kurumsal kimlik kılavuzuna (renkler, mobilyalar, logolar vb.) tam uyum sağlamak zorundadır. Franchisor, ofisi çalışma saatleri içinde kalite standartları yönünden denetleme ve personeli zorunlu eğitim programlarına tabi tutma hakkına sahiptir.

MADDE 6: GİZLİLİK VE TİCARİ SIRLAR
Franchisee, sözleşme süresince edindiği müşteri datalarını, portföy bilgilerini, yazılım kaynak kodlarını ve operasyonel know-how'ı üçüncü şahıslara açıklayamaz. Bu gizlilik yükümlülüğü sözleşme bitiminden sonra da 5 yıl devam eder.

MADDE 7: REKABET YASAĞI
Franchisee, sözleşme süresince ve sözleşmenin sona ermesinden itibaren 2 (iki) yıl süreyle, Franchisor'ın faaliyet gösterdiği gayrimenkul sektöründe kendi adına veya ortak sıfatıyla başka bir rakip marka altında faaliyet gösteremez.

MADDE 8: SÖZLEŞMENİN SÜRESİ
İşbu sözleşme imza tarihinden itibaren 5 (Beş) yıl süreyle geçerlidir. Süre bitiminden en az 3 ay önce yazılı fesih ihbarı yapılmadığı takdirde sözleşme 1'er yıllık dönemler halinde uzar.

MADDE 9: FESİH VE CEZAİ ŞARTLAR
Aylık royalty bedellerinin ödenmemesi, marka itibarının zedelenmesi veya gizlilik ihlali durumlarında Franchisor sözleşmeyi tek taraflı feshederek Franchisee'den 50.000 USD (Elli Bin Amerikan Doları) cezai şartı talep etme hakkına sahiptir.

MADDE 10: YETKİLİ MAHKEME
İşbu sözleşmenin uygulanmasından doğan uyuşmazlıklarda İstanbul Mahkemeleri yetkilidir.`
    },
    {
        id: "CON-TR-206",
        title: "Arsa Payı Karşılığı İnşaat Sözleşmesi (Kat Karşılığı)",
        officeId: "all",
        officeName: "Tüm Ofisler & Danışmanlar",
        type: "Kat Karşılığı Sözleşmesi",
        date: "22.06.2026",
        status: "Yürürlükte",
        signDate: "22.06.2026",
        parameters: {
            parties: "Arsa Sahibi (Kat Malikleri) & Yüklenici (Müteahhit)",
            price: "Paylaşım Oranı: %50 Arsa Sahibi / %50 Yüklenici",
            duration: "Proje Süresi: 6 Ay Ruhsat + 24 Ay İnşaat Yapımı",
            penalty: "Gecikme Halinde Bağımsız Bölüm Başına Aylık Gecikme Cezası",
            property: "İl/İlçe: .................... / ....................\nMahalle/Köy: ....................\nAda/Parsel: .................... / ....................\nMevcut Alan: .................... m²\nİmar Durumu: Konut / Ticari imarlı inşaat arazisi."
        },
        content: `ARSA PAYI KARŞILIĞI İNŞAAT VE SATIŞ VAADİ SÖZLEŞMESİ

MADDE 1: TARAFLAR
1.1. ARSA SAHİBİ: [Arsa Sahibi Adı Soyadı / Unvanı], TC/Vergi No: [TC/Vergi No], Adres: [Adres]
1.2. YÜKLENİCİ (MÜTEAHHİT): [Müteahhit Firma Unvanı], Ticaret Sicil No: [Sicil No], Adres: [Adres]
1.3. ARACI/DANIŞMAN: Vesta Global Gayrimenkul Yatırım A.Ş.

MADDE 2: İNŞAAT YAPILACAK TAŞINMAZIN TAPU DETAYLARI
[Gayrimenkul Detayları]

MADDE 3: SÖZLEŞMENİN KONUSU
İşbu sözleşmenin konusu, Arsa Sahibi'nin yukarıda belirtilen taşınmazı üzerinde, Yüklenici'nin imar mevzuatına, onaylı mimari projesine ve ekli teknik şartnameye uygun olarak kendi finansmanı ve maliyetiyle bina/binalar inşa etmesi, bunun karşılığında Arsa Sahibi'nin tapuda belirlenen arsa paylarını Yüklenici'ye devretmesi süreçlerinin düzenlenmesidir.

MADDE 4: BAĞIMSIZ BÖLÜM PAYLAŞIMI VE ORANLAR
Yapılacak olan inşaat sonrasındaki bağımsız bölümlerin (daire/dükkan) %50'si Arsa Sahibi'ne, %50'si Yüklenici'ye ait olacaktır. Paylaşım listesi ekteki "Bağımsız Bölüm Paylaşım Krokisi ve Listesi" uyarınca resmi tapu tescilinde uygulanacaktır.

MADDE 5: İNŞAAT SÜRESİ VE RUHSAT KOŞULLARI
5.1. Yüklenici, sözleşme tarihinden itibaren en geç 6 ay içinde onaylı projeleri hazırlatarak inşaat ruhsatını almak zorundadır.
5.2. Ruhsat alım tarihinden itibaren en geç 24 ay içinde inşaatı eksiksiz, anahtar teslim ve iskanı alınmış şekilde teslim etmeyi taahhüt eder.

MADDE 6: TESLİM GECİKMELERİ VE CEZAİ HÜKÜMLER
İnşaatın süresinde teslim edilmemesi halinde Yüklenici, gecikilen her ay için Arsa Sahibi'ne her bağımsız bölüm başına aylık [Cezai Şartlar] gecikme tazminatı (kira kaybı yardımı) ödeyecektir. Gecikmenin 6 ayı aşması durumunda Arsa Sahibi sözleşmeyi tek taraflı feshederek yarım kalan inşaatı devralma hakkına sahiptir.

MADDE 7: KADEMELİ TAPU DEVRİ AŞAMALARI
Arsa Sahibi, Yüklenici'ye ait bağımsız bölümlerin tapu devirlerini inşaatın ilerleme seviyesine göre kademeli olarak gerçekleştirecektir:
- %20'si subasman seviyesi tamamlandığında,
- %20'si kaba inşaat (betonarme karkas) bittiğinde,
- %20'si duvarlar ve ince işlerin yarısı bittiğinde,
- %20'si iskan belgesi (yapı kullanma izni) başvurusunda,
- Kalan %20'si anahtar teslimi yapılıp çevre düzenlemesi bittiğinde devredilir.

MADDE 8: YÜKLENİCİNİN SORUMLULUKLARI VE İŞ GÜVENLİĞİ
Şantiyedeki her türlü iş güvenliği, SGK primleri, belediye harç ve cezaları, üçüncü şahıslara veya çevre binalara verilecek zararlardan hukuki ve cezai olarak tamamen Yüklenici sorumludur.

MADDE 9: TEKNİK ŞARTNAME STANDARTLARI
Kullanılacak kaba ve ince yapı malzemeleri, beton sınıfı (en az C35/C40), demir kalitesi, asansör, doğrama ve vitrifiye markaları sözleşmenin eki olan "Teknik Şartname" listesine göre birinci sınıf malzeme ile yapılacaktır.

MADDE 10: YETKİLİ MAHKEME
İşbu sözleşmeden doğan davalarda İstanbul Mahkemeleri yetkilidir.`
    },
    {
        id: "CON-1001",
        title: "Vesta Global Gold Partner İş Ortaklığı Protokolü",
        officeId: "1",
        officeName: "Altın Ortak Acente",
        type: "Satış Sözleşmesi",
        date: "15.06.2026",
        status: "Yürürlükte",
        signDate: "16.06.2026",
        parameters: {
            parties: "Vesta Global A.Ş. & Altın Ortak Acente Yetkilileri",
            price: "Komisyon Paylaşımı: %50 / %50 • Portföy Havuz Girişi",
            duration: "İş Ortaklığı Süresi: 12 Ay (Yenilenebilir)",
            penalty: "Gizlilik ve B2B Kuralları İhlalinde Sözleşme Feshi"
        },
        content: `İŞ ORTAKLIĞI VE PORTFÖY PAYLAŞIM PROTOKOLÜ

Bu protokol, Vesta Global Gayrimenkul Yatırım A.Ş. ile Altın Ortak Acente arasında ortak portföy paylaşımı, %50/%50 komisyon bölüşümü ve B2B acente portalı kullanım koşullarını belirler. Acente, Gold Partner statüsü gereği 10 çalışan kotasına ve öncelikli ilan erişimine sahiptir. Taraflar ticari sırların korunması ve dürüstlük ilkelerine tam uyumu taahhüt ederler.`
    },
    {
        id: "CON-1002",
        title: "Bodrum Bölgesi Tek Yetkili Satış Ortaklığı Sözleşmesi",
        officeId: "2",
        officeName: "Bodrum Lüks Emlak",
        type: "Yetki Belgesi",
        date: "20.06.2026",
        status: "Onay Bekliyor",
        signDate: "-",
        parameters: {
            parties: "Vesta Global A.Ş. & Bodrum Lüks Emlak",
            price: "Sunset Hill Villa Proje Komisyon Paylaşımı: %50 / %50",
            duration: "Geçerlilik Süresi: Proje Satışları Tamamlanana Kadar",
            penalty: "Bölge İhlali Durumunda Tek Taraflı Sözleşme Feshi"
        },
        content: `BÖLGESEL TEK YETKİLİ SATIŞ ORTAKLIĞI SÖZLEŞMESİ

Bu sözleşme, Bodrum Yalıkavak Sunset Hill villa projesinin Bodrum Lüks Emlak tarafından yerel pazarda pazarlanması ve satış ortaklığı kurallarını kapsar. Satış durumunda komisyon paylaşım oranı %50 - %50 olarak uygulanacaktır. Bodrum Lüks Emlak, bölgedeki tek yetkili tanıtım ortağı olarak Vesta Global standartlarında hizmet vermeyi taahhüt eder.`
    }
];

const contracts = collection('contracts', contractsSeed);

// Get Contracts endpoint
app.get('/api/contracts', requireAuth('admin', 'office'), (req, res) => {
    const { officeId, officeName } = req.query;
    
    // If no filter (admin view), return all contracts
    if (!officeId && !officeName) {
        return res.status(200).json({ success: true, contracts });
    }
    
    let filtered = contracts.filter(c => {
        // 1. Check if explicitly assigned to this office name or office ID
        const isAssignedToThisOffice = (officeId && c.officeId === officeId.toString()) ||
            (officeName && c.officeName && c.officeName.toLowerCase() === officeName.toLowerCase());
        
        if (isAssignedToThisOffice) {
            return true;
        }
        
        // 2. Check if it is a general standard contract template visible to all
        const isGeneralStandard = c.officeId === "all" && STANDARD_CONTRACT_TYPES.includes(c.type);
        
        return isGeneralStandard;
    });
    
    return res.status(200).json({ success: true, contracts: filtered });
});

// Add Contract endpoint (Admin only)
app.post('/api/contracts/add', requireAuth('admin'), (req, res) => {
    const { officeId, title, type, content } = req.body;
    if (!officeId || !title || !type || !content) {
        return res.status(400).json({ success: false, error: "Lütfen tüm sözleşme alanlarını doldurunuz." });
    }
    
    let officeIdVal = officeId.toString();
    let officeNameVal = "Tüm Ofisler & Danışmanlar";
    
    if (officeIdVal !== "all") {
        const office = offices.find(o => o.id === officeIdVal);
        if (!office) {
            return res.status(404).json({ success: false, error: "Seçilen emlak ofisi bulunamadı." });
        }
        officeNameVal = office.name;
    }
    
    const newContract = {
        id: "CON-" + Math.floor(1000 + Math.random() * 9000),
        title,
        officeId: officeIdVal,
        officeName: officeNameVal,
        type,
        date: new Date().toLocaleDateString('tr-TR'),
        status: "Onay Bekliyor",
        signDate: "-",
        parameters: req.body.parameters || {
            parties: "Mülk Sahibi & Alıcı / Acente Tarafları",
            price: "Sözleşme Bedeli ve Komisyon Şartları",
            duration: "Sözleşmede Belirtilen Süre",
            penalty: "Standart Cezai ve Hukuki Yükümlülükler"
        },
        content
    };
    
    contracts.unshift(newContract);
    console.log(`Yeni B2B Sözleşmesi Eklendi: ${newContract.title} -> ${newContract.officeName}`);
    return res.status(201).json({ success: true, contract: newContract });
});

// Assign/Update Contract Authority endpoint (Admin only)
app.post('/api/contracts/assign', requireAuth('admin'), (req, res) => {
    const { contractId, officeId } = req.body;
    if (!contractId || !officeId) {
        return res.status(400).json({ success: false, error: "Lütfen contractId ve officeId parametrelerini belirtin." });
    }
    
    const contract = contracts.find(c => c.id === contractId);
    if (!contract) {
        return res.status(404).json({ success: false, error: "Sözleşme bulunamadı." });
    }
    
    const officeIdVal = officeId.toString();
    if (officeIdVal === "all") {
        contract.officeId = "all";
        contract.officeName = "Tüm Ofisler & Danışmanlar";
    } else {
        const office = offices.find(o => o.id === officeIdVal);
        if (!office) {
            return res.status(404).json({ success: false, error: "Seçilen emlak ofisi bulunamadı." });
        }
        contract.officeId = office.id;
        contract.officeName = office.name;
    }
    
    console.log(`Sözleşme Ataması Güncellendi: ${contract.id} (${contract.title}) -> ${contract.officeName}`);
    return res.status(200).json({ success: true, contract });
});

// Sign Contract endpoint (Office only)
app.post('/api/contracts/:id/sign', requireAuth('admin', 'office'), (req, res) => {
    const contract = contracts.find(c => c.id === req.params.id);
    if (!contract) {
        return res.status(404).json({ success: false, error: "Sözleşme bulunamadı." });
    }
    
    contract.status = "Yürürlükte";
    contract.signDate = new Date().toLocaleDateString('tr-TR');
    console.log(`B2B Sözleşmesi İmzalandı: ${contract.id} (${contract.officeName})`);
    return res.status(200).json({ success: true, contract });
});

// ==========================================
// ÇOK TARAFLI İMZA & ONAY WORKFLOW SİSTEMİ
// ==========================================

// Vesta Global Firma Bilgileri
const VESTA_GLOBAL_INFO = {
    name: "VESTA GLOBAL GAYRİMENKUL VE YATIRIM A.Ş.",
    address: "Alpaslan Mah. Aşık Veysel Blv. No:12, Melikgazi / Kayseri",
    phone: "+90 535 044 70 05",
    taxId: "İstanbul V.D. – 1234567890",
    authorizedPerson: "Mahmutcan Özyurt",
    authorizedTitle: "Yönetim Kurulu Başkanı & CEO",
    email: "info@vestaglobal.com"
};

// Sözleşme durumları
const CONTRACT_STATUS = {
    OFFICE_SIGNATURE_PENDING: "Ofis İmzası Bekleniyor",
    INVESTOR_SIGNATURE_PENDING: "Yatırımcı İmzası Bekleniyor",
    ADMIN_APPROVAL_PENDING: "Yönetici Onayı Bekleniyor",
    ACTIVE: "Yürürlükte",
    CANCELLED: "İptal Edildi"
};

/**
 * Atama nesnesi yapısı (tam model):
 * {
 *   assignmentId: string,
 *   memberId: string,
 *   contractId: string,
 *   assignDate: string,
 *   note: string,
 *   signatureFlow: 2 | 3,   // 2=admin→yatırımcı→CEO, 3=ofis→yatırımcı→CEO
 *   status: CONTRACT_STATUS,
 *   // Kim atadı:
 *   assignedBy: "admin" | "office" | "advisor",
 *   assignedByName: string,
 *   assignedByOfficeId: string | null,
 *   assignedByOfficeName: string | null,
 *   assignedByOfficeAddress: string | null,
 *   assignedByOfficePhone: string | null,
 *   assignedByOfficeEmail: string | null,
 *   assignedByOfficeRegion: string | null,
 *   assignedByOfficeStatus: string | null,
 *   // Ofis imzası (3-sig flow):
 *   officeSigned: boolean,
 *   officeSignedDate: string | null,
 *   officeSignerName: string | null,
 *   // Yatırımcı imzası:
 *   investorSigned: boolean,
 *   investorSignedDate: string | null,
 *   investorName: string | null,
 *   investorEmail: string | null,
 *   investorPhone: string | null,
 *   // Admin/CEO onayı:
 *   adminApproved: boolean,
 *   adminApprovedDate: string | null,
 *   adminApproverName: string | null,
 *   adminApproverTitle: string | null,
 * }
 */
const investorContractAssignmentsSeed = [
    {
        assignmentId: "ASG-MOCK-PEND",
        memberId: "1",
        contractId: "CON-TR-203",
        assignDate: "20.06.2026",
        note: "CEO Onayı bekleyen yer gösterme belgesi.",
        signatureFlow: 3,
        status: "Yönetici Onayı Bekleniyor",
        assignedBy: "advisor",
        assignedByName: "Caner Yılmaz",
        assignedByOfficeId: "1",
        assignedByOfficeName: "Altın Ortak Acente",
        officeSigned: true,
        officeSignedDate: "20.06.2026",
        officeSignerName: "Caner Yılmaz",
        investorSigned: true,
        investorSignedDate: "21.06.2026",
        investorName: "Mehmet Can",
        investorEmail: "investor@vestaglobal.com",
        investorPhone: "+90 532 111 2233",
        investorIdentity: "32145698712",
        investorBirthDate: "1988-05-12",
        investorAddress: "Nispetiye Cad. No:12 D:4 Etiler, Beşiktaş / İstanbul",
        adminApproved: false,
        adminApprovedDate: null,
        adminApproverName: null,
        adminApproverTitle: null
    },
    {
        assignmentId: "ASG-MOCK-APP",
        memberId: "1",
        contractId: "CON-TR-204",
        assignDate: "10.05.2026",
        note: "Yürürlükteki kira sözleşmesi.",
        signatureFlow: 3,
        status: "Yürürlükte",
        assignedBy: "advisor",
        assignedByName: "Caner Yılmaz",
        assignedByOfficeId: "1",
        assignedByOfficeName: "Altın Ortak Acente",
        officeSigned: true,
        officeSignedDate: "10.05.2026",
        officeSignerName: "Caner Yılmaz",
        investorSigned: true,
        investorSignedDate: "12.05.2026",
        investorName: "Mehmet Can",
        investorEmail: "investor@vestaglobal.com",
        investorPhone: "+90 532 111 2233",
        investorIdentity: "32145698712",
        investorBirthDate: "1988-05-12",
        investorAddress: "Nispetiye Cad. No:12 D:4 Etiler, Beşiktaş / İstanbul",
        adminApproved: true,
        adminApprovedDate: "15.05.2026",
        adminApproverName: "Mahmutcan Özyurt",
        adminApproverTitle: "Yönetim Kurulu Başkanı & CEO"
    },
    {
        assignmentId: "ASG-MOCK-EXP",
        memberId: "1",
        contractId: "CON-TR-202",
        assignDate: "01.01.2025",
        note: "Süresi geçmiş pazarlama yetki belgesi.",
        signatureFlow: 3,
        status: "Süresi Geçti",
        assignedBy: "advisor",
        assignedByName: "Caner Yılmaz",
        assignedByOfficeId: "1",
        assignedByOfficeName: "Altın Ortak Acente",
        officeSigned: true,
        officeSignedDate: "01.01.2025",
        officeSignerName: "Caner Yılmaz",
        investorSigned: true,
        investorSignedDate: "02.01.2025",
        investorName: "Mehmet Can",
        investorEmail: "investor@vestaglobal.com",
        investorPhone: "+90 532 111 2233",
        investorIdentity: "32145698712",
        investorBirthDate: "1988-05-12",
        investorAddress: "Nispetiye Cad. No:12 D:4 Etiler, Beşiktaş / İstanbul",
        adminApproved: true,
        adminApprovedDate: "05.01.2025",
        adminApproverName: "Mahmutcan Özyurt",
        adminApproverTitle: "Yönetim Kurulu Başkanı & CEO"
    }
];

const investorContractAssignments = collection('investorContractAssignments', investorContractAssignmentsSeed);

// ─── YARDIMCI: Atama nesnesi oluşturma ───────────────────────────
function buildAssignment(memberId, contractId, options = {}) {
    const {
        assignedBy = "admin",
        assignedByName = "Vesta Global Admin",
        officeId = null,
        note = "",
        parameters = null
    } = options;

    const office = officeId ? offices.find(o => o.id === officeId.toString()) : null;
    const member = members.find(m => m.id === memberId.toString());
    const signatureFlow = (assignedBy === "office" || assignedBy === "advisor") ? 3 : 2;
    const initialStatus = signatureFlow === 3
        ? CONTRACT_STATUS.OFFICE_SIGNATURE_PENDING
        : CONTRACT_STATUS.INVESTOR_SIGNATURE_PENDING;

    const contract = contracts.find(c => c.id === contractId);
    const defaultParams = contract ? (contract.parameters || {}) : {
        parties: "—",
        price: "—",
        duration: "—",
        penalty: "—",
        property: "—"
    };
    const finalParameters = {
        ...defaultParams,
        ...(parameters || {})
    };

    return {
        assignmentId: `ASG-${Date.now()}`,
        memberId: memberId.toString(),
        contractId,
        assignDate: new Date().toLocaleDateString('tr-TR'),
        note,
        signatureFlow,
        status: initialStatus,
        parameters: finalParameters,
        // Atayan taraf
        assignedBy,
        assignedByName,
        assignedByOfficeId: office ? office.id : null,
        assignedByOfficeName: office ? office.name : null,
        assignedByOfficeAddress: office ? (office.address || "—") : null,
        assignedByOfficePhone: office ? office.phone : null,
        assignedByOfficeEmail: office ? office.email : null,
        assignedByOfficeRegion: office ? office.region : null,
        assignedByOfficeStatus: office ? office.status : null,
        // Ofis imzası
        officeSigned: false,
        officeSignedDate: null,
        officeSignerName: null,
        // Yatırımcı imzası (Alıcı bilgileri atama anında doldurulur)
        investorSigned: false,
        investorSignedDate: null,
        investorName: member ? member.name : null,
        investorEmail: member ? member.email : null,
        investorPhone: member ? member.phone : null,
        investorIdentity: member && member.profile && member.profile.identityNumber ? member.profile.identityNumber : "32145698712",
        investorBirthDate: member && member.profile && member.profile.birthDate ? member.profile.birthDate : "1988-05-12",
        investorAddress: member && member.profile && member.profile.address ? member.profile.address : "Nispetiye Cad. No:12 D:4 Etiler, Beşiktaş / İstanbul",
        // Admin onayı
        adminApproved: false,
        adminApprovedDate: null,
        adminApproverName: null,
        adminApproverTitle: null,
    };
}

// ─── POST /api/investor-contracts/assign ─────────────────────────
// Admin, ofis veya danışman tarafından yatırımcıya sözleşme ata
app.post('/api/investor-contracts/assign', requireAuth('admin', 'office'), (req, res) => {
    const { memberId, contractId, note, assignedBy, assignedByName, officeId, parameters } = req.body;
    if (!memberId || !contractId) {
        return res.status(400).json({ success: false, error: "memberId ve contractId zorunludur." });
    }

    const member = members.find(m => m.id === memberId.toString());
    if (!member) return res.status(404).json({ success: false, error: "Yatırımcı bulunamadı." });

    const contract = contracts.find(c => c.id === contractId);
    if (!contract) return res.status(404).json({ success: false, error: "Sözleşme bulunamadı." });

    // Aynı sözleşme zaten atanmışsa kaldır ve yeni ekle (yeniden ata)
    const existingIdx = investorContractAssignments.findIndex(
        a => a.memberId === memberId.toString() && a.contractId === contractId
    );
    if (existingIdx !== -1) {
        investorContractAssignments.splice(existingIdx, 1);
    }

    const assignment = buildAssignment(memberId, contractId, {
        assignedBy: assignedBy || "admin",
        assignedByName: assignedByName || "Vesta Global Admin",
        officeId: officeId || null,
        note: note || "",
        parameters: parameters || null
    });
    investorContractAssignments.push(assignment);

    console.log(`[ASSIGN] ${assignment.assignedByName} → ${member.name} → ${contract.title} (${assignment.signatureFlow}-imza)`);
    return res.status(200).json({
        success: true,
        assignment,
        member: { id: member.id, name: member.name },
        contract: { id: contract.id, title: contract.title }
    });
});

// ─── POST /api/investor-contracts/office-sign ────────────────────
// Ofis / Danışman kendi attığı sözleşmeyi imzalar (3-sig flow, 1. adım)
app.post('/api/investor-contracts/office-sign', requireAuth('admin', 'office'), (req, res) => {
    const { memberId, contractId, signerName } = req.body;
    if (!memberId || !contractId) {
        return res.status(400).json({ success: false, error: "memberId ve contractId zorunludur." });
    }

    const assignment = investorContractAssignments.find(
        a => a.memberId === memberId.toString() && a.contractId === contractId
    );
    if (!assignment) return res.status(404).json({ success: false, error: "Atama bulunamadı." });
    if (assignment.signatureFlow !== 3) {
        return res.status(400).json({ success: false, error: "Bu sözleşme için ofis imzası gerekmez (2-imza akışı)." });
    }
    if (assignment.status !== CONTRACT_STATUS.OFFICE_SIGNATURE_PENDING) {
        return res.status(400).json({ success: false, error: `Mevcut durum ofis imzasına uygun değil: ${assignment.status}` });
    }

    assignment.officeSigned = true;
    assignment.officeSignedDate = new Date().toLocaleDateString('tr-TR');
    assignment.officeSignerName = signerName || assignment.assignedByName;
    assignment.status = CONTRACT_STATUS.INVESTOR_SIGNATURE_PENDING;

    console.log(`[OFFICE-SIGN] ${assignment.officeSignerName} → ${contractId}`);
    return res.status(200).json({ success: true, assignment });
});

// ─── POST /api/investor-contracts/:contractId/investor-sign ──────
// Yatırımcı sözleşmeyi imzalar ve bilgileri sözleşmeye işler
app.post('/api/investor-contracts/:contractId/investor-sign', requireAuth('member'), (req, res) => {
    const { contractId } = req.params;
    const { memberId } = req.body;

    const assignment = investorContractAssignments.find(
        a => a.memberId === memberId.toString() && a.contractId === contractId
    );
    if (!assignment) return res.status(404).json({ success: false, error: "Bu sözleşme size atanmamış." });
    if (assignment.status !== CONTRACT_STATUS.INVESTOR_SIGNATURE_PENDING) {
        return res.status(400).json({ success: false, error: `Şu an imzaya uygun durum değil: ${assignment.status}` });
    }

    const member = members.find(m => m.id === memberId.toString());
    if (!member) return res.status(404).json({ success: false, error: "Yatırımcı bulunamadı." });

    const mProfile = member.profile || {};
    const signDate = new Date().toLocaleDateString('tr-TR');
    assignment.investorSigned = true;
    assignment.investorSignedDate = signDate;
    assignment.investorName = member.name;
    assignment.investorEmail = member.email;
    assignment.investorPhone = member.phone;
    assignment.investorIdentity = mProfile.identityNumber || assignment.investorIdentity || "32145698712";
    assignment.investorBirthDate = mProfile.birthDate || assignment.investorBirthDate || "1988-05-12";
    assignment.investorAddress = mProfile.address || assignment.investorAddress || "Nispetiye Cad. No:12 D:4 Etiler, Beşiktaş / İstanbul";
    assignment.status = CONTRACT_STATUS.ADMIN_APPROVAL_PENDING;

    console.log(`[INVESTOR-SIGN] ${member.name} → ${contractId} → Yönetici onayı bekleniyor`);
    return res.status(200).json({ success: true, signedDate: signDate, assignment });
});

// ─── POST /api/investor-contracts/:contractId/admin-approve ──────
// Admin / CEO son onayı verir → Yürürlükte
app.post('/api/investor-contracts/:contractId/admin-approve', requireAuth('admin'), (req, res) => {
    const { contractId } = req.params;
    const { memberId } = req.body;
    const approverName = req.body.approverName || req.body.adminName;
    const approverTitle = req.body.approverTitle || req.body.adminTitle;

    const assignment = investorContractAssignments.find(
        a => a.memberId === memberId.toString() && a.contractId === contractId
    );
    if (!assignment) return res.status(404).json({ success: false, error: "Atama bulunamadı." });
    if (assignment.status !== CONTRACT_STATUS.ADMIN_APPROVAL_PENDING) {
        return res.status(400).json({ success: false, error: `Şu an onaya uygun durum değil: ${assignment.status}` });
    }

    assignment.adminApproved = true;
    assignment.adminApprovedDate = new Date().toLocaleDateString('tr-TR');
    assignment.adminApproverName = approverName || VESTA_GLOBAL_INFO.authorizedPerson;
    assignment.adminApproverTitle = approverTitle || VESTA_GLOBAL_INFO.authorizedTitle;
    assignment.status = CONTRACT_STATUS.ACTIVE;

    const member = members.find(m => m.id === memberId.toString());
    console.log(`[ADMIN-APPROVE] ${assignment.adminApproverName} → ${contractId} → Yürürlükte`);
    return res.status(200).json({ success: true, approvedDate: assignment.adminApprovedDate, assignment });
});

// ─── POST /api/investor-contracts/unassign ───────────────────────
app.post('/api/investor-contracts/unassign', requireAuth('admin', 'office'), (req, res) => {
    const { memberId, contractId } = req.body;
    if (!memberId || !contractId) {
        return res.status(400).json({ success: false, error: "memberId ve contractId zorunludur." });
    }
    const idx = investorContractAssignments.findIndex(
        a => a.memberId === memberId.toString() && a.contractId === contractId
    );
    if (idx === -1) return res.status(404).json({ success: false, error: "Bu atama bulunamadı." });
    investorContractAssignments.splice(idx, 1);
    return res.status(200).json({ success: true });
});

// ─── GET /api/investor-contracts ─────────────────────────────────
// Yatırımcının sözleşmelerini getir (email veya memberId ile)
app.get('/api/investor-contracts', requireAuth('member', 'admin', 'office'), (req, res) => {
    const { memberId, email } = req.query;
    let member = null;
    if (memberId) member = members.find(m => m.id === memberId.toString());
    else if (email) member = members.find(m => m.email.toLowerCase() === email.toLowerCase());
    if (!member) return res.status(404).json({ success: false, error: "Yatırımcı bulunamadı." });

    const assignments = investorContractAssignments.filter(a => a.memberId === member.id.toString());
    const result = assignments.map(a => {
        const contract = contracts.find(c => c.id === a.contractId);
        if (!contract) return null;
        return {
            ...contract,
            ...a,
            status: a.status,
            adminApproved: a.adminApproved,
            contractId: contract.id
        };
    }).filter(Boolean);

    return res.status(200).json({ success: true, contracts: result, member: { id: member.id, name: member.name, email: member.email, phone: member.phone } });
});

// ─── GET /api/investor-contracts/pending-approval ────────────────
// Admin paneli: Yönetici onayı bekleyen tüm sözleşmeler
app.get('/api/investor-contracts/pending-approval', requireAuth('admin'), (req, res) => {
    const pending = investorContractAssignments.filter(a => a.status === CONTRACT_STATUS.ADMIN_APPROVAL_PENDING);
    const result = pending.map(a => {
        const member = members.find(m => m.id === a.memberId);
        const contract = contracts.find(c => c.id === a.contractId);
        if (!contract) return null;
        return {
            ...contract,
            ...a,
            status: a.status,
            adminApproved: a.adminApproved,
            memberName: member ? member.name : '-',
            memberEmail: member ? member.email : '-',
            contractId: contract.id
        };
    }).filter(Boolean);
    return res.status(200).json({ success: true, pending: result });
});

// ─── GET /api/investor-contracts/all ─────────────────────────────
// Admin: Tüm atama özeti
app.get('/api/investor-contracts/all', requireAuth('admin', 'office'), (req, res) => {
    const summary = investorContractAssignments.map(a => {
        const member = members.find(m => m.id === a.memberId);
        const contract = contracts.find(c => c.id === a.contractId);
        if (!contract) return null;
        return {
            ...contract,
            ...a,
            status: a.status,
            adminApproved: a.adminApproved,
            memberName: member ? member.name : '-',
            memberEmail: member ? member.email : '-',
            memberAssignedOfficeId: member ? member.assignedOfficeId : null,
            memberAssignedOfficeName: member ? member.assignedOfficeName : null,
            contractId: contract.id
        };
    }).filter(Boolean);
    return res.status(200).json({ success: true, assignments: summary, vestaInfo: VESTA_GLOBAL_INFO });
});

// ─── POST /api/investor-contracts/update-status ──────────────────
app.post('/api/investor-contracts/update-status', requireAuth('admin'), (req, res) => {
    const { contractId, memberId, status } = req.body;
    if (!contractId || !memberId || !status) {
        return res.status(400).json({ success: false, error: "contractId, memberId ve status zorunludur." });
    }
    const assignment = investorContractAssignments.find(
        a => a.memberId === memberId.toString() && a.contractId === contractId
    );
    if (!assignment) {
        return res.status(404).json({ success: false, error: "Atama bulunamadı." });
    }
    assignment.status = status;
    if (status === 'Yürürlükte') {
        assignment.adminApproved = true;
        assignment.adminApprovedDate = new Date().toLocaleDateString('tr-TR');
        if (!assignment.adminApproverName) {
            assignment.adminApproverName = VESTA_GLOBAL_INFO.authorizedPerson;
            assignment.adminApproverTitle = VESTA_GLOBAL_INFO.authorizedTitle;
        }
    } else {
        assignment.adminApproved = false;
    }
    console.log(`[STATUS-UPDATE] B2C Contract ${contractId} status updated to: ${status}`);
    return res.status(200).json({ success: true, assignment });
});

// ─── POST /api/contracts/update-status ───────────────────────────
app.post('/api/contracts/update-status', requireAuth('admin'), (req, res) => {
    const { contractId, status } = req.body;
    if (!contractId || !status) {
        return res.status(400).json({ success: false, error: "contractId ve status zorunludur." });
    }
    const contract = contracts.find(c => c.id === contractId);
    if (!contract) {
        return res.status(404).json({ success: false, error: "Sözleşme bulunamadı." });
    }
    contract.status = status;
    if (status === 'Yürürlükte' && !contract.signDate) {
        contract.signDate = new Date().toLocaleDateString('tr-TR');
    }
    console.log(`[STATUS-UPDATE] B2B Contract ${contractId} status updated to: ${status}`);
    return res.status(200).json({ success: true, contract });
});

// ─── GET /api/vesta-info ─────────────────────────────────────────
app.get('/api/vesta-info', (req, res) => {
    return res.status(200).json({ success: true, info: VESTA_GLOBAL_INFO });
});

// Sunucuyu Başlat
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Express sunucusu http://localhost:${PORT} üzerinde çalışıyor.`);
    });
}

module.exports = app;
