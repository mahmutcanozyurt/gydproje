const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { Resend } = require('resend');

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

// Kayıtlı Yatırımcı Üyeler Veri Deposu (In-memory registered members database)
const members = [
    {
        id: "1",
        name: "Mehmet Can",
        email: "investor@vestaglobal.com",
        password: "investor2026",
        phone: "+90 555 444 3322",
        lastActive: "22.06.2026, 01:54:12"
    }
];

// Üye Talepleri Veri Deposu (In-memory B2B/B2C leads database)
const leads = [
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

// Gelen Talepleri Listeleme API Rotası (B2B Dashboard için)
app.get('/api/leads', (req, res) => {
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
        password,
        phone,
        lastActive: new Date().toLocaleString('tr-TR')
    };

    members.push(newMember);
    console.log(`Yeni Üye Kaydedildi: ${newMember.name} (${newMember.email})`);
    return res.status(200).json({ success: true, member: { name: newMember.name, email: newMember.email, phone: newMember.phone } });
});

app.post('/api/members/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ success: false, error: "Lütfen e-posta ve şifrenizi giriniz." });
    }

    const member = members.find(m => m.email.toLowerCase() === email.toLowerCase() && m.password === password);
    if (!member) {
        return res.status(400).json({ success: false, error: "Hatalı e-posta veya şifre!" });
    }

    // Son aktiflik tarihini güncelle
    member.lastActive = new Date().toLocaleString('tr-TR');
    console.log(`Üye Girişi Başarılı: ${member.name}. Son aktiflik güncellendi.`);
    return res.status(200).json({ success: true, member: { name: member.name, email: member.email, phone: member.phone } });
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
        return res.status(200).json({ success: true, member: { name: member.name, email: member.email, phone: member.phone } });
    } else {
        return res.status(400).json({ success: false, error: "Hatalı Yatırımcı Erişim Kodu!" });
    }
});

app.get('/api/members', (req, res) => {
    return res.status(200).json({ success: true, members });
});

// Sunucuyu Başlat
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Express sunucusu http://localhost:${PORT} üzerinde çalışıyor.`);
    });
}

module.exports = app;
