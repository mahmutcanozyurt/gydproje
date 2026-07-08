// ─── Oturum token'ı: /api isteklerine Authorization başlığı otomatik eklenir ───
(() => {
    const origFetch = window.fetch.bind(window);
    window.fetch = (input, init = {}) => {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (url.startsWith('/api')) {
            const token = sessionStorage.getItem('vestaToken');
            if (token) {
                init.headers = { ...(init.headers || {}), 'Authorization': `Bearer ${token}` };
            }
        }
        return origFetch(input, init);
    };
})();

document.addEventListener('DOMContentLoaded', () => {
    const isCorporatePage = document.body.classList.contains('dashboard-body');
    const isAgencyPage = document.body.classList.contains('agency-body');

    // Helper function to format price values to Turkish Lira currency format
    function formatPriceCurrency(value) {
        if (value === null || value === undefined) return '';
        const trimmed = String(value).trim();
        if (!trimmed) return '';
        
        // If it contains % symbol, it's a percentage, preserve it
        if (trimmed.includes('%')) {
            return trimmed;
        }
        
        // Strip dots, commas, spaces, TL, and ₺
        const cleanNumber = trimmed.replace(/[\.,\s\u20BA]/g, '').replace(/TL/gi, '');
        if (cleanNumber && /^\d+$/.test(cleanNumber)) {
            const num = parseInt(cleanNumber, 10);
            return `${num.toLocaleString('tr-TR')} ₺`;
        }
        return trimmed;
    }

    // Automatically format prices on blur (capture phase to handle dynamic elements)
    document.addEventListener('blur', (e) => {
        if (e.target && (e.target.id === 'paramPrice' || e.target.id === 'propYetBedel' || e.target.id === 'wSatimPrice' || e.target.id === 'asPrice')) {
            e.target.value = formatPriceCurrency(e.target.value);
        }
    }, true);

    // AbortControllers for preventing overlapping network requests
    let officesFetchController = null;
    let employeesFetchController = null;
    let assignedInvestorsFetchController = null;
    let contractsFetchController = null;
    let b2bContractFilter = 'pending';
    let investorContractSortOrder = 'none';
    let investorContractStatusFilter = 'all';
    let investorContractsCache = null;
    let vestaInfoCache = null;
    let applyInvestorContractsFilterAndRender = null;
    let applyInvestorContractsFilterAndRenderAgency = null;

    // Optimized client-side caching
    let officesCache = null;
    let membersCache = null;
    let leadsCache = null;
    let b2bContractsCache = null;

    // Early binding for global modals to avoid undefined errors
    window.openInvestorContractAssignModal = () => {
        console.warn("Sözleşme atama modalı henüz yüklenmedi.");
    };

    // ==========================================
    // 0. GLOBAL THEME MANAGER (DARK / LIGHT MODE)
    // ==========================================
    const updateThemeUI = (theme) => {
        const themeIcons = document.querySelectorAll('#themeToggleBtn i, #headerThemeToggleBtn i, #mobileHeaderThemeToggleBtn i');
        if (theme === 'light') {
            document.body.classList.add('light-mode');
            themeIcons.forEach(icon => {
                icon.className = 'fa-solid fa-moon';
            });
            const btnSpan = document.querySelector('#themeToggleBtn span');
            if (btnSpan) btnSpan.textContent = 'Koyu Tema';
        } else {
            document.body.classList.remove('light-mode');
            themeIcons.forEach(icon => {
                icon.className = 'fa-solid fa-sun';
            });
            const btnSpan = document.querySelector('#themeToggleBtn span');
            if (btnSpan) btnSpan.textContent = 'Açık Tema';
        }
    };

    // Load saved theme (varsayılan: açık tema — kurumsal spacious light görünüm)
    const savedTheme = localStorage.getItem('vesta-theme') || 'light';
    updateThemeUI(savedTheme);

    // Bind event listeners to any theme toggle buttons on the page
    document.addEventListener('click', (e) => {
        const themeBtn = e.target.closest('#themeToggleBtn, #headerThemeToggleBtn, #mobileHeaderThemeToggleBtn');
        if (themeBtn) {
            e.preventDefault();
            const currentTheme = document.body.classList.contains('light-mode') ? 'light' : 'dark';
            const newTheme = currentTheme === 'light' ? 'dark' : 'light';
            localStorage.setItem('vesta-theme', newTheme);
            updateThemeUI(newTheme);
        }
    });
    // ==========================================
    // 1. HEADER SCROLL EFFECT
    // ==========================================
    const header = document.querySelector('.site-header');
    window.addEventListener('scroll', () => {
        if (header) {
            if (window.scrollY > 50) {
                header.classList.add('scrolled');
            } else {
                header.classList.remove('scrolled');
            }
        }
    });

    // ==========================================
    // 2. MOBILE MENU TOGGLE
    // ==========================================
    const mobileMenuToggle = document.getElementById('mobileMenuToggle');
    const navMenu = document.getElementById('navMenu');

    if (mobileMenuToggle && navMenu) {
        mobileMenuToggle.addEventListener('click', () => {
            navMenu.classList.toggle('active');
            mobileMenuToggle.classList.toggle('active');
            // Toggle hamburger animation
            const bars = mobileMenuToggle.querySelectorAll('.bar');
            if (mobileMenuToggle.classList.contains('active')) {
                bars[0].style.transform = 'rotate(45deg) translate(5px, 6px)';
                bars[1].style.opacity = '0';
                bars[2].style.transform = 'rotate(-45deg) translate(5px, -6px)';
            } else {
                bars[0].style.transform = 'none';
                bars[1].style.opacity = '1';
                bars[2].style.transform = 'none';
            }
        });
    }

    // Navigasyon linklerine tıklandığında menüyü kapat
    const navLinks = document.querySelectorAll('.nav-link');
    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            navMenu.classList.remove('active');
            mobileMenuToggle.classList.remove('active');
            const bars = mobileMenuToggle.querySelectorAll('.bar');
            bars.forEach(bar => bar.style.transform = 'none');
            bars[1].style.opacity = '1';
            
            // Active class değiştirme
            navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');
        });
    });

    // ==========================================
    // 3. WIZARD MODAL AÇILIŞ / KAPANIŞ
    // ==========================================
    const modal = document.getElementById('wizardModal');
    const openModalBtns = document.querySelectorAll('.open-modal-btn');
    const closeModalBtn = document.getElementById('closeWizardBtn');

    const openModal = (e) => {
        if (!modal) return;
        modal.classList.add('active');
        document.body.style.overflow = 'hidden'; // Scroll kilitle
        
        let targetType = 'alim';
        if (e && e.currentTarget) {
            targetType = e.currentTarget.getAttribute('data-type') || 'alim';
        }
        
        resetWizard(targetType);

        // Pre-populate fields with logged-in user details if available
        const nameVal = sessionStorage.getItem('investorName');
        const emailVal = sessionStorage.getItem('investorEmail');
        const phoneVal = sessionStorage.getItem('investorPhone');

        const wNameInput = document.getElementById('wName');
        const wEmailInput = document.getElementById('wEmail');
        const wPhoneInput = document.getElementById('wPhone');

        if (wNameInput && nameVal) wNameInput.value = nameVal;
        if (wEmailInput && emailVal) wEmailInput.value = emailVal;
        if (wPhoneInput && phoneVal) wPhoneInput.value = phoneVal;
    };

    const closeModal = () => {
        if (!modal) return;
        modal.classList.remove('active');
        document.body.style.overflow = ''; // Scroll aç
    };

    openModalBtns.forEach(btn => btn.addEventListener('click', openModal));
    if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);

    // Dışarı tıklayınca kapatma
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeModal();
            }
        });
    }

    // ==========================================
    // 4. İL & İLÇE DİNAMİK VERİ YAPISI (81 İL VE TÜM İLÇELER)
    // ==========================================
    let turkeyCitiesData = [];

    // Türkçe karakter duyarlı baş harf büyütme yardımcısı
    const capitalizeTurkish = (str) => {
        if (!str) return '';
        return str.split(' ').map(word => {
            if (!word) return '';
            const firstChar = word.charAt(0);
            let upperFirst = firstChar;
            if (firstChar === 'i') upperFirst = 'İ';
            else if (firstChar === 'ı') upperFirst = 'I';
            else if (firstChar === 'ş') upperFirst = 'Ş';
            else if (firstChar === 'ç') upperFirst = 'Ç';
            else if (firstChar === 'ğ') upperFirst = 'Ğ';
            else if (firstChar === 'ü') upperFirst = 'Ü';
            else if (firstChar === 'ö') upperFirst = 'Ö';
            else upperFirst = firstChar.toUpperCase();
            
            return upperFirst + word.slice(1);
        }).join(' ');
    };

    const handleCityChange = (citySelect, districtSelect) => {
        const selectedCityName = citySelect.value;
        districtSelect.innerHTML = ''; // Temizle

        if (!selectedCityName) {
            districtSelect.innerHTML = '<option value="">Önce il seçin</option>';
            districtSelect.disabled = true;
            return;
        }

        const cityData = turkeyCitiesData.find(c => c.name === selectedCityName);
        if (!cityData || !cityData.counties) {
            districtSelect.innerHTML = '<option value="">Önce il seçin</option>';
            districtSelect.disabled = true;
            return;
        }

        // İlçeleri Türkçe harflere göre alfabetik sırala
        const sortedCounties = [...cityData.counties].sort((a, b) => a.localeCompare(b, 'tr'));

        districtSelect.innerHTML = '<option value="">İlçe seçiniz...</option>';
        sortedCounties.forEach(county => {
            const option = document.createElement('option');
            option.value = county;
            option.textContent = capitalizeTurkish(county);
            districtSelect.appendChild(option);
        });

        districtSelect.disabled = false;
    };

    // İl dropdown'larını doldurma fonksiyonu
    const populateCityDropdowns = () => {
        const alimCitySelect = document.getElementById('wAlimCity');
        const satimCitySelect = document.getElementById('wSatimCity');

        // İlleri Türkçe harflere göre alfabetik sırala
        const sortedCities = [...turkeyCitiesData].sort((a, b) => a.name.localeCompare(b.name, 'tr'));

        const buildOptions = (selectEl) => {
            selectEl.innerHTML = '<option value="">İl seçiniz...</option>';
            sortedCities.forEach(city => {
                const option = document.createElement('option');
                option.value = city.name;
                option.textContent = capitalizeTurkish(city.name);
                selectEl.appendChild(option);
            });
        };

        if (alimCitySelect) buildOptions(alimCitySelect);
        if (satimCitySelect) buildOptions(satimCitySelect);
    };

    // JSON dosyasından il/ilçe verilerini yükle
    const loadLocationData = async () => {
        try {
            const response = await fetch('./turkey-cities.json');
            turkeyCitiesData = await response.json();
            populateCityDropdowns();
        } catch (error) {
            console.error("Türkiye il/ilçe verileri yüklenirken hata oluştu:", error);
        }
    };

    // Alım ve Satım Adımları için Event Listener'ları ata
    const alimCitySelect = document.getElementById('wAlimCity');
    const alimDistrictSelect = document.getElementById('wAlimDistrict');
    const satimCitySelect = document.getElementById('wSatimCity');
    const satimDistrictSelect = document.getElementById('wSatimDistrict');

    if (alimCitySelect && alimDistrictSelect) {
        alimCitySelect.addEventListener('change', () => handleCityChange(alimCitySelect, alimDistrictSelect));
    }
    if (satimCitySelect && satimDistrictSelect) {
        satimCitySelect.addEventListener('change', () => handleCityChange(satimCitySelect, satimDistrictSelect));
    }

    // Veriyi hemen yükle
    loadLocationData();

    // ==========================================
    // 5. ÇOK ADIMLI SİHİRBAZ MANTIĞI (WIZARD)
    // ==========================================
    const wizardForm = document.getElementById('wizardForm');
    const steps = {
        1: document.getElementById('step1'),
        '2A': document.getElementById('step2Alim'),
        '2B': document.getElementById('step2Satim'),
        3: document.getElementById('step3')
    };

    const stepDots = document.querySelectorAll('.step-dot');
    const stepLines = document.querySelectorAll('.step-line');
    const transactionTypeInput = document.getElementById('wTransactionType');
    const transactionTabBtns = document.querySelectorAll('.transaction-tabs .tab-btn');

    let currentStepIndex = 1; // 1, 2, 3
    let activeStepKey = '1';

    // İşlem Türü Sekmeleri (Alım/Satım Butonları)
    transactionTabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            transactionTabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const type = btn.getAttribute('data-type');
            transactionTypeInput.value = type;
        });
    });

    // İlerlemeyi Güncelle
    const updateProgressIndicator = (stepNum) => {
        stepDots.forEach((dot, index) => {
            const dotStep = parseInt(dot.getAttribute('data-step'));
            dot.classList.remove('active', 'completed');
            
            if (dotStep < stepNum) {
                dot.classList.add('completed');
            } else if (dotStep === stepNum) {
                dot.classList.add('active');
            }
        });
    };

    // Adım Değiştirme Fonksiyonu
    const goToStep = (stepKey) => {
        // Tüm adımları gizle
        Object.values(steps).forEach(stepEl => {
            if (stepEl) stepEl.classList.remove('active');
        });

        // İlgili adımı göster
        if (steps[stepKey]) {
            steps[stepKey].classList.add('active');
            activeStepKey = stepKey;
        }

        // İlerleme çubuğunu güncelle (Step 2A veya 2B, her ikisi de görselde 2. adımdır)
        if (stepKey === '1') {
            currentStepIndex = 1;
        } else if (stepKey === '2A' || stepKey === '2B') {
            currentStepIndex = 2;
        } else if (stepKey === '3') {
            currentStepIndex = 3;
        }
        updateProgressIndicator(currentStepIndex);
    };

    // Sihirbazı Sıfırla
    const resetWizard = (targetType = 'alim') => {
        wizardForm.reset();
        
        // İşlem türünü seçilen tipe göre ayarla
        transactionTabBtns.forEach(btn => {
            btn.classList.remove('active');
            if (btn.getAttribute('data-type') === targetType) {
                btn.classList.add('active');
            }
        });
        transactionTypeInput.value = targetType;

        // İlçeleri pasifleştir
        if (alimDistrictSelect) {
            alimDistrictSelect.innerHTML = '<option value="">Önce il seçin</option>';
            alimDistrictSelect.disabled = true;
        }
        if (satimDistrictSelect) {
            satimDistrictSelect.innerHTML = '<option value="">Önce il seçin</option>';
            satimDistrictSelect.disabled = true;
        }

        goToStep('1');
    };

    // Adım 1'den Adım 2'ye Geçiş
    const btnStep1Next = document.getElementById('btnStep1Next');
    if (btnStep1Next) {
        btnStep1Next.addEventListener('click', () => {
            // Form validation for step 1
            const nameInput = document.getElementById('wName');
            const phoneInput = document.getElementById('wPhone');
            const emailInput = document.getElementById('wEmail');
            
            if (!nameInput.value.trim()) {
                alert("Lütfen adınızı soyadınızı giriniz.");
                nameInput.focus();
                return;
            }
            if (!phoneInput.value.trim()) {
                alert("Lütfen telefon numaranızı giriniz.");
                phoneInput.focus();
                return;
            }
            if (!emailInput.value.trim()) {
                alert("Lütfen e-posta adresinizi giriniz.");
                emailInput.focus();
                return;
            }

            // Seçilen işlem türüne göre ilgili 2. adıma geç
            const txType = transactionTypeInput.value;
            if (txType === 'satim') {
                goToStep('2B');
            } else {
                goToStep('2A');
            }
        });
    }

    // Geri Butonları
    const backBtns = document.querySelectorAll('.btn-back');
    backBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            goToStep('1');
        });
    });

    // Geç (Skip) Butonları
    const skipBtns = document.querySelectorAll('.btn-skip');
    skipBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            goToStep('3'); // Doğrudan başarı ekranına atla
        });
    });

    // E-posta Gönderim Yardımcısı (Express Backend -> Resend API)
    const sendFormEmail = async (name, email, phone, subject, rawData) => {
        try {
            const response = await fetch('/api/send-email', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    name: name,
                    email: email,
                    phone: phone,
                    subject: subject,
                    rawData: rawData
                })
            });
            const result = await response.json();
            return result.success;
        } catch (error) {
            console.error("E-posta gönderimi sırasında bir hata oluştu:", error);
            return false;
        }
    };

    // Wizard Form Gönderimi
    if (wizardForm) {
        wizardForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const formData = new FormData(wizardForm);
            const data = {};
            formData.forEach((value, key) => {
                if (key === 'satimPrice') {
                    data[key] = formatPriceCurrency(value);
                } else {
                    data[key] = value;
                }
            });

            // Boş veya seçilmeyen alan kontrolü
            if (data.transactionType === 'alim') {
                if (!data.alimService) {
                    alert("Lütfen ilgilendiğiniz hizmeti seçiniz.");
                    document.getElementById('wAlimService').focus();
                    return;
                }
                if (!data.alimCity) {
                    alert("Lütfen yatırım yapmak istediğiniz ili seçiniz.");
                    document.getElementById('wAlimCity').focus();
                    return;
                }
                if (!data.alimDistrict) {
                    alert("Lütfen yatırım yapmak istediğiniz ilçeyi seçiniz.");
                    document.getElementById('wAlimDistrict').focus();
                    return;
                }
                if (!data.alimBudget) {
                    alert("Lütfen yatırım bütçenizi seçiniz.");
                    document.getElementById('wAlimBudget').focus();
                    return;
                }
                if (!data.alimReturn) {
                    alert("Lütfen yatırım geri dönüş beklentinizi seçiniz.");
                    document.getElementById('wAlimReturn').focus();
                    return;
                }
                if (!data.alimDuration) {
                    alert("Lütfen yatırım süresi beklentinizi seçiniz.");
                    document.getElementById('wAlimDuration').focus();
                    return;
                }
            } else if (data.transactionType === 'satim') {
                if (!data.satimType) {
                    alert("Lütfen satışı düşündüğünüz mülkün türünü seçiniz.");
                    document.getElementById('wSatimType').focus();
                    return;
                }
                if (!data.satimCity) {
                    alert("Lütfen mülkün bulunduğu ili seçiniz.");
                    document.getElementById('wSatimCity').focus();
                    return;
                }
                if (!data.satimDistrict) {
                    alert("Lütfen mülkün bulunduğu ilçeyi seçiniz.");
                    document.getElementById('wSatimDistrict').focus();
                    return;
                }
                if (!data.satimTitle) {
                    alert("Lütfen tapu durumunu seçiniz.");
                    document.getElementById('wSatimTitle').focus();
                    return;
                }
                if (!data.satimAda || !data.satimAda.trim()) {
                    alert("Lütfen Ada No giriniz.");
                    document.getElementById('wSatimAda').focus();
                    return;
                }
                if (!data.satimParsel || !data.satimParsel.trim()) {
                    alert("Lütfen Parsel No giriniz.");
                    document.getElementById('wSatimParsel').focus();
                    return;
                }
                if (!data.satimArea || parseFloat(data.satimArea) <= 0) {
                    alert("Lütfen geçerli bir Alan (m²) giriniz.");
                    document.getElementById('wSatimArea').focus();
                    return;
                }
                if (!data.satimPrice || !data.satimPrice.trim()) {
                    alert("Lütfen talep edilen fiyatı giriniz.");
                    document.getElementById('wSatimPrice').focus();
                    return;
                }
            }
            
            const submitBtn = wizardForm.querySelector('button[type="submit"]');
            const originalBtnText = submitBtn.innerHTML;
            submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gönderiliyor...';
            submitBtn.disabled = true;
            
            console.log("Vesta Global Wizard Form Data Submitted:", data);

            const txType = data.transactionType === 'satim' ? 'Satım' : 'Alım';
            const emailSent = await sendFormEmail(
                data.fullName, 
                data.email, 
                data.phone, 
                `Yeni Gayrimenkul Yatırım Talebi (${txType}) - ${data.fullName}`, 
                data
            );

            submitBtn.innerHTML = originalBtnText;
            submitBtn.disabled = false;

            if (emailSent) {
                goToStep('3'); // Başarı ekranına yönlendir
                if (sessionStorage.getItem('investorName')) {
                    fetchAndRenderInvestorDashboard();
                    loadInvestorSales();
                }
            } else {
                alert("Talebiniz e-posta ile gönderilirken bir sorun oluştu. Lütfen tekrar deneyiniz.");
            }
        });
    }

    // Başarı ekranındaki Kapat butonu
    const btnFinish = document.getElementById('btnFinish');
    if (btnFinish) {
        btnFinish.addEventListener('click', () => {
            closeModal();
        });
    }

    // ==========================================
    // 6. ANA SAYFA İLETİŞİM FORMU
    // ==========================================
    const mainContactForm = document.getElementById('mainContactForm');
    if (mainContactForm) {
        mainContactForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const submitBtn = mainContactForm.querySelector('button[type="submit"]');
            const originalBtnText = submitBtn.innerHTML;
            submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gönderiliyor...';
            submitBtn.disabled = true;

            const name = document.getElementById('cName').value;
            const phone = document.getElementById('cPhone').value;
            const email = document.getElementById('cEmail').value;
            const message = document.getElementById('cMessage').value;
            
            console.log("Main Contact Form Submitted:", { name, phone, email, message });

            const emailSent = await sendFormEmail(
                name, 
                email, 
                phone, 
                `Yeni İletişim Formu Mesajı - ${name}`, 
                { name, phone, email, message }
            );

            submitBtn.innerHTML = originalBtnText;
            submitBtn.disabled = false;

            if (emailSent) {
                alert("Mesajınız başarıyla iletilmiştir. Yatırım uzmanlarımız en kısa sürede sizinle iletişime geçecektir.");
                mainContactForm.reset();
            } else {
                alert("Mesajınız e-posta ile gönderilirken bir sorun oluştu. Lütfen tekrar deneyiniz.");
            }
        });
    }

    // ==========================================
    // 7. DİNAMİK SAYAÇ ANİMASYONU (STATS COUNTER)
    // ==========================================
    const statNums = document.querySelectorAll('.stat-num');
    
    const startCountAnimation = (element) => {
        const target = parseInt(element.getAttribute('data-target'));
        const duration = 2000; // 2 saniye
        const start = 0;
        let startTime = null;

        const animate = (timestamp) => {
            if (!startTime) startTime = timestamp;
            const progress = timestamp - startTime;
            const current = Math.min(Math.floor((progress / duration) * target), target);
            
            // Tamamlanan projeler, memnun müşteri ve deneyim için '+' ekleyelim
            if (target === 500 || target === 1200 || target === 15) {
                element.textContent = `${current}+`;
            } else {
                element.textContent = current;
            }

            if (progress < duration) {
                requestAnimationFrame(animate);
            } else {
                element.textContent = target === 81 ? target : `${target}+`;
            }
        };

        requestAnimationFrame(animate);
    };

    // Intersection Observer ile sayacı görünür olduğunda başlatma
    const statsSection = document.querySelector('.stats-banner');
    if (statsSection && 'IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    statNums.forEach(num => startCountAnimation(num));
                    observer.unobserve(entry.target); // Sadece bir kez tetikle
                }
            });
        }, { threshold: 0.5 });

        observer.observe(statsSection);
    } else {
        // Fallback (eğer observer yoksa doğrudan yaz)
        statNums.forEach(num => {
            const target = num.getAttribute('data-target');
            num.textContent = target === '81' ? target : `${target}+`;
        });
    }

    // ==========================================
    // 8. OTO-AÇILIŞ (BİR KEREYE MAHSUS)
    // ==========================================
    if (!localStorage.getItem('vesta_wizard_shown')) {
        setTimeout(() => {
            openModal();
            localStorage.setItem('vesta_wizard_shown', 'true');
        }, 1500);
    }

    // ==========================================
    // 9. URL PARAMETRESİ İLE MODAL AÇMA
    // ==========================================
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('open') === 'wizard' || urlParams.get('open') === 'consultation') {
        setTimeout(() => {
            openModal();
        }, 300); // Sayfa yüklendikten sonra yumuşak bir açılış
    }

    // ==========================================
    // 10. DİNAMİK HİZMET GRUBU FİLTRELEME (SERVICES FILTER)
    // ==========================================
    const filterBtns = document.querySelectorAll('.filter-btn');
    const serviceCards = document.querySelectorAll('.service-card');

    if (filterBtns.length > 0 && serviceCards.length > 0) {
        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                // Aktif butonu güncelle
                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                const filterValue = btn.getAttribute('data-filter');

                serviceCards.forEach(card => {
                    // Yumuşak geçiş için fade-out
                    card.style.opacity = '0';
                    card.style.transform = 'scale(0.96)';

                    setTimeout(() => {
                        if (filterValue === 'all' || card.classList.contains(filterValue)) {
                            card.style.display = 'flex';
                            // Ekran yerleşiminden sonra görünür yap
                            setTimeout(() => {
                                card.style.opacity = '1';
                                card.style.transform = 'scale(1)';
                            }, 50);
                        } else {
                            card.style.display = 'none';
                        }
                    }, 250);
                });
            });
        });
    }

    // Dikey adımlar tasarımı için javascript kontrolüne gerek kalmamıştır.

    // ==========================================
    // 11. PREMIUM AI INVESTMENT CHATBOT LOGIC
    // ==========================================
    const chatbotWrapper = document.getElementById('chatbotWrapper');
    const chatbotToggle = document.getElementById('chatbotToggle');
    const chatbotWindow = document.getElementById('chatbotWindow');
    const chatbotClose = document.getElementById('chatbotClose');
    const chatbotForm = document.getElementById('chatbotForm');
    const chatbotInput = document.getElementById('chatbotInput');
    const chatbotMessages = document.getElementById('chatbotMessages');
    const chatbotSuggestions = document.getElementById('chatbotSuggestions');

    let isChatbotInitialized = false;
    let redirectTimeout = null;

    // Toggle Chat Window
    if (chatbotToggle && chatbotWindow) {
        chatbotToggle.addEventListener('click', () => {
            chatbotWindow.classList.toggle('active');
            if (chatbotWindow.classList.contains('active') && !isChatbotInitialized) {
                initializeChatbot();
            }
        });
    }

    if (chatbotClose) {
        chatbotClose.addEventListener('click', () => {
            chatbotWindow.classList.remove('active');
        });
    }

    // Initialize Chatbot with Welcome Message
    const initializeChatbot = () => {
        isChatbotInitialized = true;
        if (typeof isCorporatePage !== 'undefined' && isCorporatePage) {
            addBotMessage("Merhaba! **Vesta Global Kurumsal Yapay Zeka Asistanı**'na hoş geldiniz. Şirketinize özel sanayi tesisleri, otel yatırımları, franchise ortaklıkları ve proje geliştirme süreçlerinde size rehberlik etmek için buradayım. Hangi kurumsal alanla ilgileniyorsunuz?");
        } else if (typeof isAgencyPage !== 'undefined' && isAgencyPage) {
            addBotMessage("Merhaba! **VESTA ACENTE AI** iş ortağı portalına hoş geldiniz. Acente ortaklık kuralları, %50/%50 komisyon bölüşümü, yeni mülk bildirim süreçleri veya paylaşılan portföy PDF broşürleri hakkında aklınıza takılan her şeyi bana sorabilirsiniz.");
        } else {
            addBotMessage("Merhaba! **Vesta Global Yapay Zeka Asistanı**'na hoş geldiniz. Size en uygun gayrimenkul yatırım fırsatlarını bulup yönlendirmek için burayanız. Nasıl bir yatırım düşünüyorsunuz?");
        }
    };

    // Helper to add Bot Message
    const addBotMessage = (text, htmlCard = null) => {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'chat-msg bot';
        msgDiv.innerHTML = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        
        if (htmlCard) {
            msgDiv.appendChild(htmlCard);
        }
        
        chatbotMessages.appendChild(msgDiv);
        scrollToBottom();
    };

    // Helper to add User Message
    const addUserMessage = (text) => {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'chat-msg user';
        msgDiv.textContent = text;
        chatbotMessages.appendChild(msgDiv);
        scrollToBottom();
    };

    // Scroll to bottom
    const scrollToBottom = () => {
        chatbotMessages.scrollTop = chatbotMessages.scrollHeight;
    };

    // Show Typing Indicator
    const showTypingIndicator = () => {
        const indicator = document.createElement('div');
        indicator.className = 'typing-indicator';
        indicator.id = 'chatbotTypingIndicator';
        indicator.innerHTML = `
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
        `;
        chatbotMessages.appendChild(indicator);
        scrollToBottom();
        return indicator;
    };

    // Remove Typing Indicator
    const removeTypingIndicator = () => {
        const indicator = document.getElementById('chatbotTypingIndicator');
        if (indicator) {
            indicator.remove();
        }
    };

    // Service categories data for redirection mapping
    const investmentServices = [
        {
            title: "Lüks Konut & Villa",
            desc: "Bireysel ve kurumsal alıcılara yönelik benzersiz konut, villa ve lüks rezidans portföyü.",
            url: "hizmetler/konut-ve-luks-konut.html",
            keywords: ["konut", "ev", "villa", "rezidans", "daire", "apartman", "yaşamak", "satılık ev", "kiralık ev", "yalı", "malikane", "site içi", "gayrimenkul", "mülk"]
        },
        {
            title: "Arsa & Arazi",
            desc: "Türkiye genelinde her ölçek ve bölgede yatırıma uygun arsa ve arazi portföyü ve imar analizi.",
            url: "hizmetler/arsa-ve-arazi.html",
            keywords: ["arsa", "arazi", "tarla", "bağ", "bahçe", "imarlı", "parsel", "toprak", "tarım", "zeytinlik"]
        },
        {
            title: "Sanayi & Üretim Tesisleri",
            desc: "Fabrika, imalathane ve üretim tesisi alım-satım ve kiralama süreçlerinde tam kapsamlı aracılık.",
            url: "hizmetler/sanayi-ve-uretim-tesisleri.html",
            keywords: ["sanayi", "fabrika", "imalathane", "üretim", "depo", "lojistik", "antrepo", "tesis", "atölye"]
        },
        {
            title: "Turizm & Otel Yatırımları",
            desc: "Otel, tatil köyü ve turizm tesisi yatırımlarında proje geliştirme, pazar analizi ve aracılık.",
            url: "hizmetler/turizm-ve-otel-yatirimlari.html",
            keywords: ["otel", "turizm", "pansiyon", "tatil köyü", "butik otel", "resort", "turistik", "apart otel"]
        },
        {
            title: "Ticari Aracılık",
            desc: "Her ölçekte ticari faaliyette aracılık, kurumsal kiralama ve ticari gayrimenkul eşleştirme hizmetleri.",
            url: "hizmetler/ticari-aracilik.html",
            keywords: ["ticari", "dükkan", "mağaza", "ofis", "plaza", "iş yeri", "avm", "kiralık işyeri", "ticaret", "show-room", "showroom"]
        },
        {
            title: "Franchise Aracılık",
            desc: "Franchise almak veya vermek isteyen girişimci ve markalara özel stratejik lokasyon ve marka eşleştirme.",
            url: "hizmetler/franchise-aracilik.html",
            keywords: ["franchise", "bayilik", "marka", "zincir", "şube", "temsilcilik", "isim hakkı"]
        },
        {
            title: "Proje & İş Geliştirme",
            desc: "Ticari projelerin hayata geçirilmesinde fizibilite analizi, pazar araştırması ve stratejik ortaklık desteği.",
            url: "hizmetler/proje-ve-is-gelistirme.html",
            keywords: ["proje geliştirme", "iş geliştirme", "fizibilite", "ortaklık", "kentsel dönüşüm", "proje yönetimi"]
        },
        {
            title: "Proje Satış",
            desc: "Geliştiriciler ve yatırımcılar için proje bazlı satış süreçlerinde pazarlama yönetimi ve danışmanlık.",
            url: "hizmetler/proje-satis.html",
            keywords: ["proje satışı", "toplu satış", "müteahhit", "inşaat projesi", "lansman"]
        },
        {
            title: "Finansal Mentörlük",
            desc: "Yatırım stratejisi, risk analizi ve finansal karar süreçlerinde üst düzey portföy yönetimi ve mentörlük.",
            url: "hizmetler/finansal-mentorluk.html",
            keywords: ["mentörlük", "finansal", "danışmanlık", "portföy", "varlık yönetimi", "risk analizi", "yatırım stratejisi", "getiri"]
        }
    ];

    // Cancel redirection helper
    window.cancelChatbotRedirect = () => {
        if (redirectTimeout) {
            clearTimeout(redirectTimeout);
            redirectTimeout = null;
            
            // Remove redirect notices from UI
            const notices = document.querySelectorAll('.redirect-notice');
            notices.forEach(n => {
                n.innerHTML = '<span style="color:#2ECC71;"><i class="fa-solid fa-circle-check"></i> Yönlendirme iptal edildi. Sohbetimize devam edebilirsiniz.</span>';
                setTimeout(() => n.remove(), 2500);
            });
        }
    };

    // Conversational replies map for general chatter
    const conversationalResponses = [
        {
            keys: ["merhaba", "selam", "hey", "mrb", "iyi günler", "iyi akşamlar", "merhabalar", "selamlar"],
            reply: "Merhaba! Vesta Global Yatırım Asistanı'na hoş geldiniz. Size nasıl yardımcı olabilirim? Lüks konut, arsa, otel veya fabrika gibi hangi yatırım alanıyla ilgileniyorsunuz?"
        },
        {
            keys: ["nasılsın", "nasıl gidiyor", "keyifler", "iyi misin", "naber", "ne var ne yok"],
            reply: "Teşekkür ederim! Sizlere en kazançlı gayrimenkul fırsatlarını sunabilmek için her an çalışıyorum. Siz nasılsınız, bugün nasıl bir yatırım yapmayı düşünüyorsunuz?"
        },
        {
            keys: ["kimsin", "nesin", "adın ne", "adınız ne", "sen kimsin", "robot", "yapay zeka", "asistan"],
            reply: "Ben Vesta Global için özel geliştirilmiş bir Yapay Zeka Asistanıyım. Lüks konut, imarlı arsa, otel veya fabrika yatırımı gibi taleplerinizi anlayıp sizi doğru hizmet sayfasına yönlendiriyorum."
        },
        {
            keys: ["vesta kimdir", "vesta global", "firma", "şirket", "hakkınızda", "ne iş yapıyorsunuz", "hizmetleriniz"],
            reply: "Vesta Global; Türkiye genelinde lüks konut, imarlı arsa, otel ve sanayi tesislerinde uzman danışmanlık ve portföy yönetimi sunan seçkin bir gayrimenkul danışmanlık firmasıdır."
        },
        {
            keys: ["neredesiniz", "ofis nerede", "adresiniz", "adres ne", "yeriniz nerede", "konum", "adres"],
            reply: "Ofisimiz İstanbul Levent'te, Büyükdere Caddesi üzerindedir. Dilerseniz iletişim bölümünden haritamıza bakabilir ya da doğrudan bir yatırım danışmanımızın sizi araması için numaranızı bırakabilirsiniz."
        },
        {
            keys: ["teşekkürler", "teşekkür ederim", "sağol", "eyvallah", "teşekkür", "ok", "tamam"],
            reply: "Rica ederim! Yardımcı olabildiysem ne mutlu. Yatırım hedefleriniz için dilediğiniz zaman bana sorabilirsiniz!"
        }
    ];

    // Check if input matches conversational questions
    const checkConversationalInput = (text) => {
        const cleanText = text.toLowerCase().trim()
            .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g,""); // Noktalama işaretlerini temizle
        
        for (const chat of conversationalResponses) {
            for (const key of chat.keys) {
                // Tam eşleşme veya kelimenin cümle içinde tam bir kelime olarak bulunması
                const regex = new RegExp(`\\b${key}\\b`, 'i');
                if (cleanText === key || regex.test(cleanText)) {
                    return chat.reply;
                }
            }
        }
        return null;
    };

    // Parse input text and match investment category
    const parseUserInput = (text) => {
        const cleanText = text.toLowerCase().trim();
        let matchedService = null;
        let highestMatchCount = 0;

        // Simple keyword match count matching
        investmentServices.forEach(service => {
            let matchCount = 0;
            service.keywords.forEach(keyword => {
                if (cleanText.includes(keyword)) {
                    matchCount++;
                }
            });

            if (matchCount > highestMatchCount) {
                highestMatchCount = matchCount;
                matchedService = service;
            }
        });

        return matchedService;
    };

    // Handle bot response logic
    const handleBotResponse = (userInputText) => {
        showTypingIndicator();

        // Simulate thinking time
        setTimeout(() => {
            removeTypingIndicator();
            
            // Cancel any pending redirect first
            if (redirectTimeout) {
                clearTimeout(redirectTimeout);
                redirectTimeout = null;
            }

            // 1. Önce yatırım kategorisi eşleşmesi kontrol edilir (Asıl amaç yönlendirme)
            const matched = parseUserInput(userInputText);

            if (matched) {
                // Create a beautiful premium card
                const cardDiv = document.createElement('div');
                cardDiv.className = 'chatbot-card';
                cardDiv.innerHTML = `
                    <div class="chatbot-card-title">${matched.title}</div>
                    <div class="chatbot-card-desc">${matched.desc}</div>
                    <a href="${matched.url}" class="chatbot-card-link">Detaylı İncele <i class="fa-solid fa-arrow-right"></i></a>
                `;

                // Add redirect countdown notice
                const redirectNotice = document.createElement('div');
                redirectNotice.className = 'redirect-notice';
                redirectNotice.innerHTML = `
                    <span>Sizi 3 saniye içinde <strong>${matched.title}</strong> sayfamıza yönlendiriyorum...</span>
                    <div class="timer-bar"></div>
                    <button class="cancel-redirect-btn" onclick="cancelChatbotRedirect()">Yönlendirmeyi İptal Et</button>
                `;
                cardDiv.appendChild(redirectNotice);

                addBotMessage(`İstediğiniz yatırım alanını anladım. Size en uygun çözüm ortağımız **${matched.title}** alanıdır. İlgili hizmetimizi sizin için buldum:`, cardDiv);

                // Trigger Redirect after 3s
                redirectTimeout = setTimeout(() => {
                    window.location.href = matched.url;
                }, 3000);

            } else {
                // 2. Yatırım eşleşmesi yoksa, normal günlük sohbet kelimeleri taranır
                const chatReply = checkConversationalInput(userInputText);
                
                if (chatReply) {
                    addBotMessage(chatReply);
                } else {
                    // 3. Hiçbiri eşleşmiyorsa genel yardım/fallback mesajı verilir
                    if (typeof isCorporatePage !== 'undefined' && isCorporatePage) {
                        addBotMessage("Kurumsal yatırım talebinizi tam olarak sınıflandıramadım. Sanayi imarlı arsalar, üretim tesisleri, otel devirleri veya franchise ortaklıkları hakkında bilgi almak istiyorsanız bana sorabilirsiniz. Dilerseniz sol menüden **B2B Talep Formu** sayfamızı ziyaret edebilirsiniz.");
                    } else if (typeof isAgencyPage !== 'undefined' && isAgencyPage) {
                        addBotMessage("Acente ortağı sorunuzu tam olarak yanıtlayamadım. Komisyon hakediş takibi, mülk bildirimi veya PDF broşür paketleri hakkında bilgi almak isterseniz hızlı öneri butonlarını kullanabilir ya da doğrudan B2B hattımızdan bize ulaşabilirsiniz.");
                    } else {
                        addBotMessage("Talebinizi tam olarak sınıflandırıp yönlendiremedim. Vesta Global olarak lüks konut, arsa, fabrika, otel, ticari mülk veya franchise alanlarında uzmanız. Bu alanlardan hangisiyle ilgileniyorsunuz? Ya da doğrudan uzmanlarımızın sizi araması için **Yatırıma Başla** formunu doldurabilirsiniz.");
                    }
                }
            }
        }, 1200);
    };

    // Chat Form Submit
    if (chatbotForm) {
        chatbotForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const text = chatbotInput.value.trim();
            if (!text) return;

            addUserMessage(text);
            chatbotInput.value = '';
            handleBotResponse(text);
        });
    }

    // Quick suggestions buttons click listener
    if (chatbotSuggestions) {
        chatbotSuggestions.addEventListener('click', (e) => {
            const btn = e.target.closest('.suggestion-btn');
            if (!btn) return;

            const query = btn.getAttribute('data-query');
            addUserMessage(btn.textContent);
            handleBotResponse(query);
        });
    }

    // ==========================================
    // B2B SHARED CONTRACT MODAL AND ACTIONS
    // ==========================================
    const viewContractModal = document.getElementById('viewContractModal');
    const closeViewContractModalBtn = document.getElementById('closeViewContractModalBtn');


    // ==========================================
    // SÖZLEŞME BELGE ÜRETİCİ - ÇOK TARAFLI İMZA
    // ==========================================

    /**
     * Sözleşme belgesi için HTML içerik üretir.
     * assignment: yatırımcı atama nesnesi (signatureFlow, taraf bilgileri vs.)
     * contract: temel sözleşme şablonu
     * vestaInfo: Vesta Global firma bilgileri
     */
    function generatePropertyTableHTML(propertyText, contractId) {
        if (!propertyText || propertyText === '—') return '—';
        const cleanVal = (val) => {
            if (!val) return '';
            if (val.includes('....')) return '';
            return val.trim();
        };

        if (contractId === 'CON-TR-203') {
            const match1 = propertyText.match(/1\.\s*Taşınmaz Adresi\/Tapu:\s*(.*?)\s*Gösterim Tarihi:\s*(.*)/) || [];
            const match2 = propertyText.match(/2\.\s*Taşınmaz Adresi\/Tapu:\s*(.*?)\s*Gösterim Tarihi:\s*(.*)/) || [];
            const match3 = propertyText.match(/3\.\s*Taşınmaz Adresi\/Tapu:\s*(.*?)\s*Gösterim Tarihi:\s*(.*)/) || [];
            
            let html = `
            <table class="meta-table" style="width:100%; border-collapse:collapse; margin-top:10px; margin-bottom:15px;">
                <thead>
                    <tr style="background-color:#F7F4EE; color:#0B3B24; font-weight:700;">
                        <th style="padding:8px 12px; border:1px solid #E5E5E5; text-align:left; width:10%;">Sıra</th>
                        <th style="padding:8px 12px; border:1px solid #E5E5E5; text-align:left;">Taşınmaz Adresi / Tapu Bilgisi</th>
                        <th style="padding:8px 12px; border:1px solid #E5E5E5; text-align:left; width:25%;">Gösterim Tarihi</th>
                    </tr>
                </thead>
                <tbody>`;
            const val1 = cleanVal(match1[1]);
            const val2 = cleanVal(match2[1]);
            const val3 = cleanVal(match3[1]);
            
            if (val1) {
                html += `
                    <tr>
                        <td style="padding:8px 12px; border:1px solid #E5E5E5; font-weight:bold;">1</td>
                        <td style="padding:8px 12px; border:1px solid #E5E5E5;">${val1}</td>
                        <td style="padding:8px 12px; border:1px solid #E5E5E5;">${cleanVal(match1[2])}</td>
                    </tr>`;
            }
            if (val2) {
                html += `
                    <tr>
                        <td style="padding:8px 12px; border:1px solid #E5E5E5; font-weight:bold;">2</td>
                        <td style="padding:8px 12px; border:1px solid #E5E5E5;">${val2}</td>
                        <td style="padding:8px 12px; border:1px solid #E5E5E5;">${cleanVal(match2[2])}</td>
                    </tr>`;
            }
            if (val3) {
                html += `
                    <tr>
                        <td style="padding:8px 12px; border:1px solid #E5E5E5; font-weight:bold;">3</td>
                        <td style="padding:8px 12px; border:1px solid #E5E5E5;">${val3}</td>
                        <td style="padding:8px 12px; border:1px solid #E5E5E5;">${cleanVal(match3[2])}</td>
                    </tr>`;
            }
            if (!val1 && !val2 && !val3) {
                html += `
                    <tr>
                        <td colspan="3" style="padding:15px; text-align:center; color:#999; font-style:italic;">Gösterilen taşınmaz bulunmamaktadır.</td>
                    </tr>`;
            }
            html += `</tbody></table>`;
            return html;
        }

        const lines = propertyText.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length === 0) return '—';

        const isKeyValue = lines.every(line => line.includes(':'));
        if (!isKeyValue) {
            return propertyText.replace(/\n/g, '<br>');
        }

        const pairs = [];
        lines.forEach(line => {
            const parts = line.split(':');
            if (parts.length >= 2) {
                pairs.push({
                    key: parts[0].trim(),
                    value: cleanVal(parts.slice(1).join(':').trim())
                });
            }
        });

        let html = `<table class="meta-table" style="width:100%; border-collapse:collapse; margin-top:10px; margin-bottom:15px;">`;
        for (let i = 0; i < pairs.length; i += 2) {
            const p1 = pairs[i];
            const p2 = pairs[i + 1];

            html += `<tr>`;
            html += `<td class="label" style="font-weight:700; background-color:#F7F4EE; width:20%; color:#0B3B24; padding:8px 12px; border:1px solid #E5E5E5;">${p1.key}</td>`;
            if (p2) {
                html += `<td style="padding:8px 12px; border:1px solid #E5E5E5; width:30%;">${p1.value || '—'}</td>`;
                html += `<td class="label" style="font-weight:700; background-color:#F7F4EE; width:20%; color:#0B3B24; padding:8px 12px; border:1px solid #E5E5E5;">${p2.key}</td>`;
                html += `<td style="padding:8px 12px; border:1px solid #E5E5E5; width:30%;">${p2.value || '—'}</td>`;
            } else {
                html += `<td colspan="3" style="padding:8px 12px; border:1px solid #E5E5E5;">${p1.value || '—'}</td>`;
            }
            html += `</tr>`;
        }
        html += `</table>`;
        return html;
    }

    function buildContractDocHTML(assignment, contract, vestaInfo = {}) {
        const v = vestaInfo || {};
        const isThreeStep = assignment && assignment.signatureFlow === 3;
        const today = new Date().toLocaleDateString('tr-TR');

        // Taraflar bölümü
        let partiesHTML = '';
        let partyIndex = 1;

        // TARAF 1 — Atayan Ofis (3-imza akışında)
        if (isThreeStep && assignment.assignedByOfficeName) {
            partiesHTML += `
                <h3 style="font-size:13px; color:#0B3B24; margin:20px 0 8px 0; text-transform:uppercase; letter-spacing:1px;">
                    ${partyIndex++}. TARAF — ARACI KURUM (ATAYAN OFİS)
                </h3>
                <table class="meta-table" style="margin-bottom:16px;">
                    <tr><td class="label">Unvan</td><td>${assignment.assignedByOfficeName}</td>
                        <td class="label">Bölge</td><td>${assignment.assignedByOfficeRegion || '—'}</td></tr>
                    <tr><td class="label">Telefon</td><td>${assignment.assignedByOfficePhone || '—'}</td>
                        <td class="label">E-Posta</td><td>${assignment.assignedByOfficeEmail || '—'}</td></tr>
                    <tr><td class="label">Adres</td><td colspan="3">${assignment.assignedByOfficeAddress || '—'}</td></tr>
                    <tr><td class="label">Yetkili</td><td>${assignment.officeSignerName || assignment.assignedByName || '—'}</td>
                        <td class="label">Ortak. Statüsü</td><td>${assignment.assignedByOfficeStatus || '—'}</td></tr>
                </table>`;
        }

        // TARAF — Yatırımcı (her zaman)
        const investorName = assignment ? (assignment.investorName || '—') : '—';
        const investorEmail = assignment ? (assignment.investorEmail || '—') : '—';
        const investorPhone = assignment ? (assignment.investorPhone || '—') : '—';
        const investorIdentity = assignment ? (assignment.investorIdentity || '—') : '—';
        const investorBirthDate = assignment ? (assignment.investorBirthDate || '—') : '—';
        const investorAddress = assignment ? (assignment.investorAddress || '—') : '—';

        let contractContent = contract.content || '';
        const propertyVal = (assignment && assignment.parameters && assignment.parameters.property)
            || (contract.parameters && contract.parameters.property)
            || '';
        const formattedProperty = generatePropertyTableHTML(propertyVal, contract.id);
        contractContent = contractContent.replace('[Gayrimenkul Detayları]', formattedProperty);

        const priceVal = (assignment && assignment.parameters && assignment.parameters.price)
            || (contract.parameters && contract.parameters.price)
            || '....................';
        const penaltyVal = (assignment && assignment.parameters && assignment.parameters.penalty)
            || (contract.parameters && contract.parameters.penalty)
            || '....................';
        const durationVal = (assignment && assignment.parameters && assignment.parameters.duration)
            || (contract.parameters && contract.parameters.duration)
            || '....................';
        const partiesVal = (assignment && assignment.parameters && assignment.parameters.parties)
            || (contract.parameters && contract.parameters.parties)
            || '....................';

        contractContent = contractContent
            .replace(/\[Sözleşme Bedeli\]/g, priceVal)
            .replace(/\[Cezai Şartlar\]/g, penaltyVal)
            .replace(/\[Sözleşme Süresi\]/g, durationVal)
            .replace(/\[Taraflar\]/g, partiesVal);

        if (assignment) {
            if (contract.type === 'Kira Sözleşmesi') {
                contractContent = contractContent
                    .replace('[Kiraya Veren Adı Soyadı / Firma Unvanı]', investorName)
                    .replace('[TC/Vergi No]', investorIdentity)
                    .replace('[Adres]', investorAddress)
                    .replace('[Telefon]', investorPhone);
            } else if (contract.type === 'Yetki Belgesi') {
                contractContent = contractContent
                    .replace('[Mülk Sahibi Adı Soyadı / Unvanı]', investorName)
                    .replace('[TC/Vergi No]', investorIdentity)
                    .replace('[Tebligat Adresi]', investorAddress)
                    .replace('[Telefon]', investorPhone);
            }
        }

        partiesHTML += `
            <h3 style="font-size:13px; color:#0B3B24; margin:20px 0 8px 0; text-transform:uppercase; letter-spacing:1px;">
                ${partyIndex++}. TARAF — YATIRIMCI
            </h3>
            <table class="meta-table" style="margin-bottom:16px;">
                <tr><td class="label">Ad Soyad</td><td>${investorName}</td>
                    <td class="label">T.C. / Pasaport No</td><td>${investorIdentity}</td></tr>
                <tr><td class="label">E-Posta</td><td>${investorEmail}</td>
                    <td class="label">Telefon</td><td>${investorPhone}</td></tr>
                <tr><td class="label">Doğum Tarihi</td><td>${investorBirthDate}</td>
                    <td class="label">İmzalama Tarihi</td><td>${assignment ? (assignment.investorSignedDate || 'İmza Bekleniyor') : '—'}</td></tr>
                <tr><td class="label">Tebligat Adresi</td><td colspan="3">${investorAddress}</td></tr>
            </table>`;

        // TARAF — Vesta Global (her zaman)
        partiesHTML += `
            <h3 style="font-size:13px; color:#0B3B24; margin:20px 0 8px 0; text-transform:uppercase; letter-spacing:1px;">
                ${partyIndex++}. TARAF — HİZMET SAĞLAYICI
            </h3>
            <table class="meta-table" style="margin-bottom:16px;">
                <tr><td class="label">Unvan</td><td colspan="3">${v.name || 'VESTA GLOBAL GAYRİMENKUL VE YATIRIM A.Ş.'}</td></tr>
                <tr><td class="label">Adres</td><td colspan="3">${v.address || 'Alpaslan Mah. Aşık Veysel Blv. No:12, Melikgazi / Kayseri'}</td></tr>
                <tr><td class="label">Telefon</td><td>${v.phone || '+90 535 044 70 05'}</td>
                    <td class="label">E-Posta</td><td>${v.email || 'info@vestaglobal.com'}</td></tr>
                <tr><td class="label">Vergi Dairesi</td><td colspan="3">${v.taxId || 'İstanbul V.D. – 1234567890'}</td></tr>
                <tr><td class="label">Yetkili</td><td>${v.authorizedPerson || 'Mahmutcan Özyurt'}</td>
                    <td class="label">Görevi</td><td>${v.authorizedTitle || 'Yönetim Kurulu Başkanı & CEO'}</td></tr>
            </table>`;

        // İmza blokları
        let sigBlocksHTML = '';
        if (isThreeStep) {
            // 3 imza: Ofis | Yatırımcı | Vesta Global CEO
            sigBlocksHTML = `
                <div class="sig-box">
                    <strong>${assignment.assignedByOfficeName || 'ARACI KURUM'}</strong><br>
                    Yetkili İmza<br><br>
                    <div class="sig-line">${assignment.officeSignerName || ''}</div>
                    Tarih: ${assignment.officeSignedDate || '.....................'}
                </div>
                <div class="sig-box">
                    <strong>YATIRIMCI</strong><br>
                    ${assignment.investorName || '..............................'}<br><br>
                    <div class="sig-line"></div>
                    Tarih: ${assignment.investorSignedDate || '.....................'}
                </div>
                <div class="sig-box">
                    <strong>VESTA GLOBAL A.Ş.</strong><br>
                    ${assignment.adminApproverTitle || 'Yönetim Kurulu Başkanı & CEO'}<br><br>
                    <div class="sig-line">${assignment.adminApproverName || ''}</div>
                    Tarih: ${assignment.adminApprovedDate || '.....................'}
                </div>`;
        } else {
            // 2 imza: Yatırımcı | Vesta Global CEO
            sigBlocksHTML = `
                <div class="sig-box" style="width:45%;">
                    <strong>YATIRIMCI</strong><br>
                    ${assignment ? (assignment.investorName || '..............................') : '..............................'}<br><br>
                    <div class="sig-line"></div>
                    Tarih: ${assignment ? (assignment.investorSignedDate || '.....................') : '.....................'}
                </div>
                <div class="sig-box" style="width:45%;">
                    <strong>VESTA GLOBAL A.Ş.</strong><br>
                    ${assignment ? (assignment.adminApproverTitle || 'Yönetim Kurulu Başkanı & CEO') : 'Yönetim Kurulu Başkanı & CEO'}<br><br>
                    <div class="sig-line">${assignment ? (assignment.adminApproverName || '') : ''}</div>
                    Tarih: ${assignment ? (assignment.adminApprovedDate || '.....................') : '.....................'}
                </div>`;
        }

        const statusText = assignment ? assignment.status : (contract.status || 'Taslak');
        const assignDate = assignment ? assignment.assignDate : (contract.date || today);

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>${contract.title}</title>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600;700&display=swap');
                * { box-sizing: border-box; }
                body { font-family: 'Inter', Arial, sans-serif; padding: 50px 60px; color: #2A3439; line-height: 1.7; font-size: 13px; max-width: 900px; margin: 0 auto; }
                .header { text-align: center; border-bottom: 3px solid #0F766E; padding-bottom: 22px; margin-bottom: 28px; }
                .header h1 { margin: 0 0 4px; font-family: Georgia, serif; font-size: 26px; color: #0B3B24; letter-spacing: 3px; text-transform: uppercase; }
                .header p { margin: 0; color: #0F766E; font-size: 10px; letter-spacing: 3px; font-weight: bold; text-transform: uppercase; }
                .contract-title { font-family: Georgia, serif; font-size: 19px; color: #0B3B24; margin: 24px 0 20px; text-align: center; }
                .status-banner { display: inline-block; background: #f0f7f3; border: 1px solid #0F766E; color: #0B3B24; font-size: 10px; font-weight: 700; padding: 4px 14px; border-radius: 20px; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 20px; }
                .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 22px; font-size: 12px; }
                .meta-table td { padding: 9px 12px; border: 1px solid #E5E5E5; vertical-align: top; }
                .meta-table td.label { font-weight: 700; background-color: #F7F4EE; width: 18%; color: #0B3B24; white-space: nowrap; }
                .section-divider { border: none; border-top: 1px solid #e0d5c7; margin: 30px 0; }
                .content { font-size: 13.5px; margin-bottom: 50px; text-align: justify; color: #2A3439; white-space: pre-wrap; line-height: 1.9; }
                .signatures { display: flex; justify-content: space-${isThreeStep ? 'around' : 'between'}; margin-top: 70px; page-break-inside: avoid; gap: 20px; }
                .sig-box { ${isThreeStep ? 'flex:1;' : 'width:45%;'} border-top: 2px solid #2A3439; padding-top: 14px; text-align: center; font-size: 12px; }
                .sig-line { min-height: 36px; border-bottom: 1px dashed #999; margin: 8px auto; width: 80%; }
                .flow-badge { font-size: 10px; background: #0B3B24; color: #0F766E; padding: 3px 10px; border-radius: 4px; display: inline-block; margin-bottom: 8px; letter-spacing: 1px; }
                @media print { body { padding: 20px 30px; } }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>VESTA GLOBAL</h1>
                <p>Gayrimenkul &amp; Yatırım</p>
            </div>
            <div style="text-align:center; margin-bottom:6px;">
                <span class="flow-badge">${isThreeStep ? '3 TARAFLI SÖZLEŞME' : '2 TARAFLI SÖZLEŞME'}</span>
            </div>
            <h2 class="contract-title">${contract.title}</h2>
            <div style="text-align:center; margin-bottom:20px;">
                <span class="status-banner">${statusText}</span>
            </div>

            <table class="meta-table">
                <tr>
                    <td class="label">Sözleşme ID</td><td>#${contract.id}</td>
                    <td class="label">Sözleşme Türü</td><td>${contract.type}</td>
                </tr>
                <tr>
                    <td class="label">Oluşturma Tarihi</td><td>${assignDate}</td>
                    <td class="label">İmza Akışı</td><td>${isThreeStep ? '3 Aşamalı (Ofis → Yatırımcı → CEO)' : '2 Aşamalı (Yatırımcı → CEO)'}</td>
                </tr>
            </table>

            <hr class="section-divider">
            <h3 style="font-size:13px; color:#0B3B24; text-transform:uppercase; letter-spacing:2px; margin-bottom:16px;">Sözleşme Özel Şartları</h3>
            <table class="meta-table">
                <tr>
                    <td class="label">Taraflar</td><td>${(assignment && assignment.parameters && assignment.parameters.parties) || (contract.parameters && contract.parameters.parties) || '—'}</td>
                    <td class="label">Bedel / Komisyon</td><td>${(assignment && assignment.parameters && assignment.parameters.price) || (contract.parameters && contract.parameters.price) || '—'}</td>
                </tr>
                <tr>
                    <td class="label">Sözleşme Süresi</td><td>${(assignment && assignment.parameters && assignment.parameters.duration) || (contract.parameters && contract.parameters.duration) || '—'}</td>
                    <td class="label">Cezai Şartlar / Diğer</td><td>${(assignment && assignment.parameters && assignment.parameters.penalty) || (contract.parameters && contract.parameters.penalty) || '—'}</td>
                </tr>
            </table>

            <h3 style="font-size:13px; color:#0B3B24; text-transform:uppercase; letter-spacing:2px; margin-top:20px; margin-bottom:10px;">Gayrimenkul Detayları</h3>
            ${generatePropertyTableHTML(propertyVal, contract.id)}

            <hr class="section-divider">
            <h3 style="font-size:13px; color:#0B3B24; text-transform:uppercase; letter-spacing:2px; margin-bottom:20px;">TARAFLAR</h3>
            ${partiesHTML}

            <hr class="section-divider">
            <h3 style="font-size:13px; color:#0B3B24; text-transform:uppercase; letter-spacing:2px; margin-bottom:16px;">SÖZLEŞME METNİ</h3>
            <div class="content">${contractContent}</div>

            <div class="signatures">
                ${sigBlocksHTML}
            </div>
        </body>
        </html>`;
    }

    // ─── PDF İndir ──────────────────────────────────────────────────
    window.downloadContractPDF = (contract, assignment, vestaInfo) => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            alert("Yeni sekme açılması tarayıcınız tarafından engellendi. Pop-up engelleyiciyi kapatın.");
            return;
        }
        const html = buildContractDocHTML(assignment || null, contract, vestaInfo || {});
        printWindow.document.write(html + `<script>window.onload=function(){window.print();setTimeout(function(){window.close();},500);}<\/script>`);
        printWindow.document.close();
    };

    // ─── Word İndir ─────────────────────────────────────────────────
    window.downloadContractWord = (contract, assignment, vestaInfo) => {
        const bodyHtml = buildContractDocHTML(assignment || null, contract, vestaInfo || {});
        const wordDoc = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>${bodyHtml}</html>`;
        const blob = new Blob(['\ufeff' + wordDoc], { type: 'application/msword' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const cleanName = contract.title.replace(/[^a-zA-Z0-9ığüşöçİĞÜŞÖÇ\s]/g, '').trim().replace(/\s+/g, '_');
        a.download = `${cleanName}.doc`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    // ─── Sözleşme Detay Modal ───────────────────────────────────────
    window.showContractDetailsModal = (contract, assignment, vestaInfo) => {
        const viewContractModal = document.getElementById('viewContractModal');
        if (!viewContractModal) return;

        const vcModalId = document.getElementById('vcModalId');
        const vcModalTitle = document.getElementById('vcModalTitle');
        const vcModalSubtitle = document.getElementById('vcModalSubtitle');
        const vcModalContent = document.getElementById('vcModalContent');
        const badge = document.getElementById('vcModalStatusBadge');

        if (vcModalId) vcModalId.textContent = `SÖZLEŞME ID: #${contract.id}`;
        if (vcModalTitle) vcModalTitle.textContent = contract.title;
        if (vcModalSubtitle) {
            const partyLabel = assignment && assignment.assignedByOfficeName
                ? assignment.assignedByOfficeName
                : (contract.officeName || 'Vesta Global');
            vcModalSubtitle.textContent = `${partyLabel} • ${contract.type} • Tarih: ${assignment ? assignment.assignDate : contract.date}`;
        }

        const statusText = assignment ? assignment.status : (contract.status || 'Taslak');
        if (badge) {
            badge.textContent = statusText;
            const colorMap = {
                'Yürürlükte': '#2ECC71',
                'Yönetici Onayı Bekleniyor': '#0F766E',
                'Yatırımcı İmzası Bekleniyor': '#F1C40F',
                'Ofis İmzası Bekleniyor': '#3498DB',
                'İptal Edildi': '#E74C3C'
            };
            badge.style.color = colorMap[statusText] || '#F1C40F';
        }

        // Render the contract document HTML inside iframe
        if (vcModalContent) {
            const wrapperDiv = vcModalContent.parentElement;
            if (wrapperDiv) {
                wrapperDiv.style.maxHeight = '600px';
                wrapperDiv.style.padding = '0';
                wrapperDiv.style.background = 'white';
            }
            
            // Build the HTML content
            const fullHTML = buildContractDocHTML(assignment || null, contract, vestaInfo || {});
            
            // Set the content as an iframe
            vcModalContent.innerHTML = `<iframe id="vcContractIframe" style="width: 100%; height: 500px; border: none; background: white; margin: 0; display: block; padding: 0;"></iframe>`;
            const iframe = document.getElementById('vcContractIframe');
            if (iframe) {
                const doc = iframe.contentDocument || iframe.contentWindow.document;
                doc.open();
                doc.write(fullHTML);
                doc.close();
            }
        }

        // Workflow adımları göster
        let workflowEl = document.getElementById('vcModalWorkflow');
        if (!workflowEl) {
            workflowEl = document.createElement('div');
            workflowEl.id = 'vcModalWorkflow';
            workflowEl.style.cssText = 'margin: 14px 0; padding: 14px; background: rgba(197,168,128,0.06); border: 1px solid var(--border-color); border-radius: 6px;';
            const contentEl = document.getElementById('vcModalContent');
            if (contentEl && contentEl.parentNode) {
                contentEl.parentNode.insertBefore(workflowEl, contentEl);
            }
        }
        if (assignment) {
            const steps = assignment.signatureFlow === 3
                ? [
                    { label: 'Ofis İmzası', done: assignment.officeSigned, date: assignment.officeSignedDate, by: assignment.officeSignerName },
                    { label: 'Yatırımcı İmzası', done: assignment.investorSigned, date: assignment.investorSignedDate, by: assignment.investorName },
                    { label: 'CEO Onayı', done: assignment.adminApproved, date: assignment.adminApprovedDate, by: assignment.adminApproverName }
                ]
                : [
                    { label: 'Yatırımcı İmzası', done: assignment.investorSigned, date: assignment.investorSignedDate, by: assignment.investorName },
                    { label: 'CEO Onayı', done: assignment.adminApproved, date: assignment.adminApprovedDate, by: assignment.adminApproverName }
                ];

            workflowEl.innerHTML = `<div style="font-size:0.72rem; text-transform:uppercase; letter-spacing:1px; color:var(--primary-color); font-weight:600; margin-bottom:10px;">${assignment.signatureFlow}-Aşamalı İmza Süreci</div>
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                ${steps.map((s, i) => `
                    <div style="display:flex; align-items:center; gap:6px; flex:1; min-width:110px;">
                        <div style="width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:0.7rem; font-weight:700; flex-shrink:0;
                            background:${s.done ? '#2ECC71' : 'rgba(197,168,128,0.15)'}; color:${s.done ? '#fff' : 'var(--primary-color)'}; border:2px solid ${s.done ? '#2ECC71' : 'var(--primary-color)'};">
                            ${s.done ? '✓' : (i + 1)}
                        </div>
                        <div>
                            <div style="font-size:0.72rem; font-weight:600; color:#fff;">${s.label}</div>
                            <div style="font-size:0.65rem; color:var(--text-dark);">${s.done ? (s.by || '') + ' · ' + (s.date || '') : 'Bekleniyor'}</div>
                        </div>
                        ${i < steps.length - 1 ? '<div style="width:20px; border-top:1px dashed var(--border-color); flex-shrink:0;"></div>' : ''}
                    </div>`).join('')}
                </div>`;
        } else {
            workflowEl.innerHTML = '';
        }

        const actionsContainer = document.getElementById('vcModalActionsContainer');
        if (actionsContainer) {
            actionsContainer.innerHTML = '';
            // PDF İndir
            const pdfBtn = document.createElement('button');
            pdfBtn.className = 'btn btn-secondary';
            pdfBtn.style.cssText = 'padding:8px 15px; font-size:0.8rem;';
            pdfBtn.innerHTML = '<i class="fa-solid fa-file-pdf" style="color:#E74C3C; margin-right:5px;"></i>PDF';
            pdfBtn.addEventListener('click', () => window.downloadContractPDF(contract, assignment, vestaInfo));
            actionsContainer.appendChild(pdfBtn);
            // Word İndir
            const wordBtn = document.createElement('button');
            wordBtn.className = 'btn btn-secondary';
            wordBtn.style.cssText = 'padding:8px 15px; font-size:0.8rem;';
            wordBtn.innerHTML = '<i class="fa-solid fa-file-word" style="color:#3498DB; margin-right:5px;"></i>Word';
            wordBtn.addEventListener('click', () => window.downloadContractWord(contract, assignment, vestaInfo));
            actionsContainer.appendChild(wordBtn);
            // Kapat
            const closeBtn = document.createElement('button');
            closeBtn.className = 'btn btn-secondary';
            closeBtn.style.cssText = 'padding:8px 20px;';
            closeBtn.textContent = 'Kapat';
            closeBtn.addEventListener('click', () => {
                viewContractModal.classList.remove('active');
                document.body.style.overflow = '';
            });
            actionsContainer.appendChild(closeBtn);
        }

        viewContractModal.classList.add('active');
        document.body.style.overflow = 'hidden';
    };

    if (closeViewContractModalBtn) {
        closeViewContractModalBtn.addEventListener('click', () => {
            if (viewContractModal) viewContractModal.classList.remove('active');
            document.body.style.overflow = '';
        });
    }

    if (viewContractModal) {
        viewContractModal.addEventListener('click', (e) => {
            if (e.target === viewContractModal) {
                viewContractModal.classList.remove('active');
                document.body.style.overflow = '';
            }
        });
    }


    if (closeViewContractModalBtn) {
        closeViewContractModalBtn.addEventListener('click', () => {
            if (viewContractModal) viewContractModal.classList.remove('active');
            document.body.style.overflow = '';
        });
    }
    
    if (viewContractModal) {
        viewContractModal.addEventListener('click', (e) => {
            if (e.target === viewContractModal) {
                viewContractModal.classList.remove('active');
                document.body.style.overflow = '';
            }
        });
    }

    // ==========================================
    // 12. B2B CORPORATE DASHBOARD INTERACTION LOGIC
    // ==========================================

    if (isCorporatePage) {
        // Sidebar Logo navigation
        const sidebarLogo = document.getElementById('sidebarLogo');
        if (sidebarLogo) {
            sidebarLogo.addEventListener('click', (e) => {
                e.preventDefault();
                const overviewLink = document.querySelector('.sidebar-link[data-tab="overview"]');
                if (overviewLink) {
                    overviewLink.click();
                }
            });
        }

        // Tab Navigation switching
        const sidebarLinks = document.querySelectorAll('.dashboard-sidebar .sidebar-link');
        const sections = document.querySelectorAll('.dashboard-section');
        const dashboardPageTitle = document.getElementById('dashboardPageTitle');

        sidebarLinks.forEach(link => {
            // Ignore normal anchors/links like returning to investor portal or logout/theme toggle
            if (link.classList.contains('return-investor') || link.id === 'logoutBtn' || link.id === 'themeToggleBtn') return;

            link.addEventListener('click', (e) => {
                e.preventDefault();

                // Remove active class from all links
                sidebarLinks.forEach(l => l.classList.remove('active'));
                // Add active class to clicked link
                link.classList.add('active');

                const tabName = link.getAttribute('data-tab');
                
                // Toggle sections visibility
                sections.forEach(sec => {
                    sec.classList.remove('active');
                });
                const targetSec = document.getElementById(`sec-${tabName}`);
                if (targetSec) {
                    targetSec.classList.add('active');
                }

                // Update title
                if (dashboardPageTitle) {
                    if (tabName === 'overview') {
                        dashboardPageTitle.textContent = 'Kurumsal Genel Bakış';
                    } else if (tabName === 'pipeline') {
                        dashboardPageTitle.textContent = 'B2B Proje Geliştirme Pipeline';
                    } else if (tabName === 'listings') {
                        dashboardPageTitle.textContent = 'Aktif Kurumsal Portföy';
                    } else if (tabName === 'apply') {
                        dashboardPageTitle.textContent = 'B2B Yatırım Talebi';
                    } else if (tabName === 'leads') {
                        dashboardPageTitle.textContent = 'Gelen Yatırım Talepleri';
                        fetchAndRenderLeads();
                    } else if (tabName === 'investors') {
                        dashboardPageTitle.textContent = 'Kayıtlı Yatırımcılar';
                        fetchAndRenderInvestors();
                    } else if (tabName === 'offices') {
                        dashboardPageTitle.textContent = 'Kayıtlı Ofisler & Acenteler';
                        fetchAndRenderOffices();
                    } else if (tabName === 'contracts') {
                        dashboardPageTitle.textContent = 'B2B Sözleşmeler & Protokoller';
                        fetchAndRenderContractsAdmin();
                        fetchAndRenderPendingInvestorContracts();
                    }
                }

                // Auto-close sidebar on mobile
                const sidebar = document.getElementById('dashboardSidebar');
                if (sidebar) {
                    sidebar.classList.remove('active');
                }
            });
        });

        // Mobile Sidebar Drawer Toggle
        const mobileToggle = document.getElementById('mobileSidebarToggle');
        const sidebar = document.getElementById('dashboardSidebar');

        if (mobileToggle && sidebar) {
            mobileToggle.addEventListener('click', () => {
                sidebar.classList.toggle('active');
            });

            // Close sidebar when clicking outside of it on mobile
            document.addEventListener('click', (e) => {
                if (!sidebar.contains(e.target) && !mobileToggle.contains(e.target) && sidebar.classList.contains('active')) {
                    sidebar.classList.remove('active');
                }
            });
        }

        // B2B Onboarding Wizard Modal logic
        const corpModal = document.getElementById('corpWizardModal');
        const openCorpBtns = document.querySelectorAll('.open-corp-wizard-btn');
        const closeCorpBtn = document.getElementById('closeCorpWizardBtn');
        const corpForm = document.getElementById('corpWizardForm');
        
        const openCorpModal = () => {
            if (corpModal) {
                corpModal.classList.add('active');
                document.body.style.overflow = 'hidden';
                resetCorpWizard();
            }
        };

        const closeCorpModal = () => {
            if (corpModal) {
                corpModal.classList.remove('active');
                document.body.style.overflow = '';
            }
        };

        openCorpBtns.forEach(btn => btn.addEventListener('click', openCorpModal));
        if (closeCorpBtn) closeCorpBtn.addEventListener('click', closeCorpModal);

        if (corpModal) {
            corpModal.addEventListener('click', (e) => {
                if (e.target === corpModal) {
                    closeCorpModal();
                }
            });
        }

        // Steps Handling inside Corp Wizard
        const corpStep1 = document.getElementById('corpStep1');
        const corpStep2 = document.getElementById('corpStep2');
        const corpStep3 = document.getElementById('corpStep3');
        const btnCorpStep1Next = document.getElementById('btnCorpStep1Next');
        const btnCorpStep2Back = document.getElementById('btnCorpStep2Back');
        const btnCorpFinish = document.getElementById('btnCorpFinish');

        const setCorpStep = (stepNumber) => {
            const dots = document.querySelectorAll('#corpWizardModal .step-dot');
            dots.forEach((dot, idx) => {
                dot.classList.remove('active', 'completed');
                const dotStep = parseInt(dot.getAttribute('data-step'));
                if (dotStep < stepNumber) dot.classList.add('completed');
                else if (dotStep === stepNumber) dot.classList.add('active');
            });

            corpStep1.classList.remove('active');
            corpStep2.classList.remove('active');
            corpStep3.classList.remove('active');

            if (stepNumber === 1) corpStep1.classList.add('active');
            else if (stepNumber === 2) corpStep2.classList.add('active');
            else if (stepNumber === 3) corpStep3.classList.add('active');
        };

        const resetCorpWizard = () => {
            if (corpForm) corpForm.reset();
            setCorpStep(1);
        };

        if (btnCorpStep1Next) {
            btnCorpStep1Next.addEventListener('click', () => {
                // Validation for Step 1
                const compName = document.getElementById('cwCompanyName').value.trim();
                const taxOffice = document.getElementById('cwTaxOffice').value.trim();
                const taxNo = document.getElementById('cwTaxNo').value.trim();
                const contactName = document.getElementById('cwContactName').value.trim();
                const phone = document.getElementById('cwPhone').value.trim();
                const email = document.getElementById('cwEmail').value.trim();

                if (!compName || !taxOffice || !taxNo || !contactName || !phone || !email) {
                    alert("Lütfen tüm kurumsal profil ve iletişim alanlarını doldurunuz.");
                    return;
                }
                setCorpStep(2);
            });
        }

        if (btnCorpStep2Back) {
            btnCorpStep2Back.addEventListener('click', () => {
                setCorpStep(1);
            });
        }

        if (btnCorpFinish) {
            btnCorpFinish.addEventListener('click', () => {
                closeCorpModal();
            });
        }

        // B2B Wizard Submission
        if (corpForm) {
            corpForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                
                const formData = new FormData(corpForm);
                const data = {};
                formData.forEach((value, key) => {
                    data[key] = value;
                });

                if (!data.investmentType || !data.budget || !data.location) {
                    alert("Lütfen yatırım odak sektörü, bütçe ve lokasyon bilgilerini doldurunuz.");
                    return;
                }

                const submitBtn = corpForm.querySelector('button[type="submit"]');
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gönderiliyor...';
                submitBtn.disabled = true;

                // Send email notification via local Express endpoint
                const emailSent = await sendFormEmail(
                    data.contactName,
                    data.email,
                    data.phone,
                    `Yeni Kurumsal B2B Yatırım Sihirbaz Talebi - ${data.companyName}`,
                    data
                );

                submitBtn.innerHTML = originalText;
                submitBtn.disabled = false;

                if (emailSent) {
                    setCorpStep(3);
                } else {
                    alert("Talebiniz e-posta ile gönderilirken bir sorun oluştu. Lütfen tekrar deneyiniz.");
                }
            });
        }

        // Static B2B Contact Form Handler
        const corpContactForm = document.getElementById('corpContactForm');
        if (corpContactForm) {
            corpContactForm.addEventListener('submit', async (e) => {
                e.preventDefault();

                const formData = new FormData(corpContactForm);
                const data = {};
                formData.forEach((val, key) => {
                    data[key] = val;
                });

                const submitBtn = corpContactForm.querySelector('button[type="submit"]');
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gönderiliyor...';
                submitBtn.disabled = true;

                const emailSent = await sendFormEmail(
                    data.contactPerson,
                    data.email,
                    data.phone,
                    `Yeni B2B Kurumsal Yatırım Talebi Formu - ${data.companyName}`,
                    data
                );

                submitBtn.innerHTML = originalText;
                submitBtn.disabled = false;

                if (emailSent) {
                    alert("Kurumsal B2B talebiniz başarıyla alınmıştır. Yatırım uzmanlarımız ve analistlerimiz en kısa sürede firmanızla iletişime geçecektir.");
                    corpContactForm.reset();
                    // Refetch leads to show new submissions immediately
                    fetchAndRenderLeads();
                } else {
                    alert("Talebiniz e-posta ile gönderilirken bir sorun oluştu. Lütfen tekrar deneyiniz.");
                }
            });
        }

        // --- GELEN TALEPLER (LEADS) DETAY ARAMA VE RENDER MANTIĞI ---
        const renderLeads = (leadsList) => {
            const tableBody = document.getElementById('leadsTableBody');
            if (!tableBody) return;
            tableBody.innerHTML = '';

            if (leadsList.length === 0) {
                tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:30px;">Henüz gelen yatırım talebi bulunmamaktadır.</td></tr>`;
                return;
            }

            leadsList.forEach(lead => {
                const tr = document.createElement('tr');
                const badgeClass = lead.type === 'Kurumsal' ? 'kurumsal' : 'bireysel';
                
                tr.innerHTML = `
                    <td>${lead.date}</td>
                    <td><span class="lead-badge ${badgeClass}">${lead.type}</span></td>
                    <td><strong>${lead.name}</strong></td>
                    <td>${lead.phone}<br><span style="font-size:0.75rem; color:var(--text-dark);">${lead.email}</span></td>
                    <td style="max-width:220px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${lead.subject}</td>
                    <td>
                        <button class="btn btn-secondary btn-sm lead-details-btn" data-id="${lead.id}">
                            Detaylar <i class="fa-solid fa-eye"></i>
                        </button>
                    </td>
                `;
                tableBody.appendChild(tr);
            });

            // Detay Butonları Event Listener
            const detailBtns = tableBody.querySelectorAll('.lead-details-btn');
            detailBtns.forEach(btn => {
                btn.addEventListener('click', () => {
                    const leadId = btn.getAttribute('data-id');
                    const selectedLead = leadsList.find(l => l.id === leadId);
                    if (selectedLead) {
                        showLeadDetailsModal(selectedLead);
                    }
                });
            });
        };

        const fetchAndRenderLeads = async () => {
            const tableBody = document.getElementById('leadsTableBody');
            if (tableBody && !leadsCache) {
                tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:20px;"><i class="fa-solid fa-spinner fa-spin"></i> Yükleniyor...</td></tr>';
            }
            if (leadsCache) {
                renderLeads(leadsCache);
            }
            try {
                const response = await fetch('/api/leads');
                const result = await response.json();
                if (result.success && result.leads) {
                    const isChanged = JSON.stringify(leadsCache) !== JSON.stringify(result.leads);
                    leadsCache = result.leads;
                    if (isChanged || !document.getElementById('leadsTableBody')?.children.length) {
                        renderLeads(leadsCache);
                    }
                }
            } catch (error) {
                console.error("Gelen talepler yüklenirken hata oluştu:", error);
            }
        };

        function renderInvestors(investorsList, officesList = []) {
            const tableBody = document.getElementById('investorsTableBody');
            if (!tableBody) return;
            tableBody.innerHTML = '';

            if (!investorsList || investorsList.length === 0) {
                tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:30px;">Henüz kayıtlı yatırımcı bulunmamaktadır.</td></tr>`;
                return;
            }

            investorsList.forEach(member => {
                const tr = document.createElement('tr');
                
                // Create select dropdown options
                let selectOptions = `<option value="">-- Seçiniz (Boşalt) --</option>`;
                officesList.forEach(office => {
                    const selected = member.assignedOfficeId === office.id ? 'selected' : '';
                    selectOptions += `<option value="${office.id}" ${selected}>${office.name}</option>`;
                });

                const assignedOfficeDisplay = member.assignedOfficeName 
                    ? `<span style="background-color:rgba(15, 118, 110, 0.15); color:var(--primary-color); font-size:0.75rem; padding:4px 8px; border-radius:4px; font-weight:600;">${member.assignedOfficeName}</span>` 
                    : `<span style="font-size:0.75rem; color:var(--text-dark); font-style:italic;">Atanmadı</span>`;

                tr.innerHTML = `
                    <td><strong>#${member.id}</strong></td>
                    <td><strong>${member.name}</strong></td>
                    <td>${member.email}</td>
                    <td>${member.phone}</td>
                    <td><span style="font-size:0.8rem; color:var(--text-dark);">${member.lastActive || '-'}</span></td>
                    <td id="assigned-office-cell-${member.id}">${assignedOfficeDisplay}</td>
                    <td>
                        <div style="display: flex; gap: 8px; align-items: center;">
                            <select class="office-select" id="office-select-${member.id}" style="padding: 6px 10px; border-radius: 4px; border: 1px solid var(--border-color); background-color: var(--card-bg); color: #FFFFFF; font-size: 0.75rem; max-width: 150px;">
                                ${selectOptions}
                            </select>
                            <button class="btn btn-primary btn-sm assign-office-btn" data-member-id="${member.id}" style="padding: 6px 12px; font-size: 0.7rem;">
                                Ata
                            </button>
                        </div>
                    </td>
                    <td>
                        <button class="btn btn-secondary btn-sm open-investor-contract-modal-btn"
                            data-member-id="${member.id}"
                            data-member-name="${member.name}"
                            style="padding: 6px 12px; font-size: 0.7rem; white-space: nowrap;">
                            <i class="fa-solid fa-file-signature" style="margin-right: 4px;"></i>Sözleşme Yönet
                        </button>
                    </td>
                `;
                tableBody.appendChild(tr);
            });

            // Add event listeners to "Ata" buttons
            const assignBtns = tableBody.querySelectorAll('.assign-office-btn');
            assignBtns.forEach(btn => {
                btn.addEventListener('click', async () => {
                    const memberId = btn.getAttribute('data-member-id');
                    const selectEl = document.getElementById(`office-select-${memberId}`);
                    const officeId = selectEl.value;

                    btn.disabled = true;
                    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';

                    try {
                        const res = await fetch('/api/members/assign', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json'
                            },
                            body: JSON.stringify({ memberId, officeId })
                        });
                        const data = await res.json();
                        if (data.success) {
                            alert("Yatırımcı ofis ataması başarıyla güncellendi.");
                            membersCache = null;
                            fetchAndRenderInvestors();
                        } else {
                            alert(data.error || "Atama sırasında bir hata oluştu.");
                            btn.disabled = false;
                            btn.innerHTML = 'Ata';
                        }
                    } catch (err) {
                        console.error("Atama isteği hatası:", err);
                        alert("Sunucuyla bağlantı kurulamadı.");
                        btn.disabled = false;
                        btn.innerHTML = 'Ata';
                    }
                });
            });
        }

        async function fetchAndRenderInvestors() {
            const tableBody = document.getElementById('investorsTableBody');
            if (tableBody && !membersCache) {
                tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:20px;"><i class="fa-solid fa-spinner fa-spin"></i> Yükleniyor...</td></tr>';
            }
            if (membersCache && officesCache) {
                renderInvestors(membersCache, officesCache);
            }
            try {
                if (!officesCache) {
                    const officesResponse = await fetch('/api/offices');
                    const officesResult = await officesResponse.json();
                    officesCache = (officesResult.success && officesResult.offices) ? officesResult.offices : [];
                }
                const response = await fetch('/api/members');
                const result = await response.json();
                if (result.success && result.members) {
                    const isChanged = JSON.stringify(membersCache) !== JSON.stringify(result.members);
                    membersCache = result.members;
                    if (isChanged || !document.getElementById('investorsTableBody')?.children.length) {
                        renderInvestors(membersCache, officesCache);
                    }
                }
            } catch (error) {
                console.error("Kayıtlı yatırımcılar yüklenirken hata oluştu:", error);
            }
        }



        function renderOffices(officesList) {
            const tableBody = document.getElementById('officesTableBody');
            if (!tableBody) return;
            tableBody.innerHTML = '';

            if (!officesList || officesList.length === 0) {
                tableBody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:30px;">Henüz kayıtlı emlak ofisi bulunmamaktadır.</td></tr>`;
                return;
            }

            officesList.forEach(office => {
                const tr = document.createElement('tr');

                const isGold = (office.status || '').toLowerCase().includes('gold');
                const statusBadge = `<span style="background-color:${isGold ? 'rgba(255, 193, 7, 0.12)' : 'rgba(160, 174, 192, 0.12)'}; color:${isGold ? '#FFC107' : '#A0AEC0'}; font-size:0.72rem; padding:4px 10px; border-radius:4px; font-weight:600; white-space:nowrap;">${office.status || '-'}</span>`;

                const codeBadge = office.code
                    ? `<code style="background-color:rgba(15, 118, 110, 0.12); color:var(--primary-color); font-size:0.72rem; padding:4px 8px; border-radius:4px; white-space:nowrap;">${office.code}</code>`
                    : `<span style="font-size:0.75rem; color:var(--text-dark); font-style:italic;">Üretilmedi</span>`;

                tr.innerHTML = `
                    <td><strong>#${office.id}</strong></td>
                    <td><strong>${office.name}</strong></td>
                    <td>${office.email}</td>
                    <td>${office.phone || '-'}</td>
                    <td>${office.region || '-'}</td>
                    <td>${statusBadge}</td>
                    <td><span style="font-size:0.8rem; color:var(--text-dark);">${office.lastActive || '-'}</span></td>
                    <td>${codeBadge}</td>
                    <td>
                        <button class="btn btn-secondary btn-sm edit-office-btn"
                            data-office-id="${office.id}"
                            style="padding: 6px 12px; font-size: 0.7rem; white-space: nowrap;">
                            <i class="fa-solid fa-pen-to-square" style="margin-right: 4px;"></i>Düzenle
                        </button>
                    </td>
                `;
                tableBody.appendChild(tr);
            });

            // "Düzenle" butonları: mevcut editOfficeModal'ı doldurup açar
            tableBody.querySelectorAll('.edit-office-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const office = (officesCache || officesList).find(o => o.id === btn.getAttribute('data-office-id'));
                    if (!office) return;

                    const modal = document.getElementById('editOfficeModal');
                    if (!modal) return;

                    const setVal = (id, value) => {
                        const el = document.getElementById(id);
                        if (el) el.value = value ?? '';
                    };
                    setVal('eoOfficeId', office.id);
                    setVal('eoOfficeName', office.name);
                    setVal('eoEmail', office.email);
                    setVal('eoPhone', office.phone);
                    setVal('eoStatus', office.status);
                    setVal('eoRegion', office.region);

                    modal.classList.add('active');
                    document.body.style.overflow = 'hidden';
                });
            });
        }

        async function fetchAndRenderOffices() {
            const tableBody = document.getElementById('officesTableBody');
            if (tableBody && !officesCache) {
                tableBody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Yükleniyor...</td></tr>';
            }
            if (officesCache) {
                renderOffices(officesCache);
            }
            if (officesFetchController) {
                officesFetchController.abort();
            }
            officesFetchController = new AbortController();
            const { signal } = officesFetchController;

            try {
                const response = await fetch('/api/offices', { signal });
                const result = await response.json();
                if (result.success && result.offices) {
                    const isChanged = JSON.stringify(officesCache) !== JSON.stringify(result.offices);
                    officesCache = result.offices;
                    if (isChanged || !document.getElementById('officesTableBody')?.children.length) {
                        renderOffices(officesCache);
                    }
                }
            } catch (error) {
                if (error.name === 'AbortError') return;
                console.error("Kayıtlı ofisler yüklenirken hata oluştu:", error);
            }
        }

        // Lead Detayları Modalı
        const leadDetailsModal = document.getElementById('leadDetailsModal');
        const closeLeadDetailsBtn = document.getElementById('closeLeadDetailsBtn');
        
        const showLeadDetailsModal = (lead) => {
            if (!leadDetailsModal) return;
            
            document.getElementById('ldClientName').textContent = lead.name;
            document.getElementById('ldDate').textContent = `${lead.type} Yatırım Talebi • ${lead.date}`;
            
            const detailsTable = document.getElementById('ldDetailsTable');
            if (detailsTable) {
                detailsTable.innerHTML = '';
                
                const labelMapping = {
                    fullName: 'Ad Soyad',
                    companyName: 'Firma Unvanı',
                    taxInfo: 'Vergi Bilgileri',
                    taxOffice: 'Vergi Dairesi',
                    taxNo: 'Vergi Numarası',
                    contactName: 'Yetkili Adı Soyadı',
                    contactPerson: 'Yetkili Adı Soyadı',
                    phone: 'Telefon',
                    email: 'E-posta',
                    country: 'Yaşadığı Ülke',
                    transactionType: 'İşlem Türü',
                    alimService: 'İlgilenilen Hizmet',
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
                    roiGoal: 'ROI Hedefi',
                    investmentCategory: 'İlgilenilen Sektör (B2B)',
                    investmentDetails: 'Yatırım Detayları & Notlar',
                    message: 'İletişim Mesajı'
                };

                const formatValue = (key, value) => {
                    if (key === 'transactionType') return value === 'satim' ? 'Satım (Mülk Satışı)' : 'Alım (Yatırım Arayışı)';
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

                Object.keys(labelMapping).forEach(key => {
                    const details = lead.details || {};
                    if (details[key] !== undefined && details[key] !== null && details[key] !== '') {
                        const tr = document.createElement('tr');
                        tr.innerHTML = `
                            <td style="padding:12px 10px; border-bottom:1px solid rgba(197,168,128,0.1); font-weight:600; color:var(--text-secondary); font-size:0.8rem; width:40%;">${labelMapping[key]}</td>
                            <td style="padding:12px 10px; border-bottom:1px solid rgba(197,168,128,0.1); color:var(--text-color, #FFFFFF); font-size:0.85rem;">${formatValue(key, details[key])}</td>
                        `;
                        detailsTable.appendChild(tr);
                    }
                });
            }

            leadDetailsModal.classList.add('active');
            document.body.style.overflow = 'hidden';
        };

        if (closeLeadDetailsBtn) {
            closeLeadDetailsBtn.addEventListener('click', () => {
                leadDetailsModal.classList.remove('active');
                document.body.style.overflow = '';
            });
        }
        
        if (leadDetailsModal) {
            leadDetailsModal.addEventListener('click', (e) => {
                if (e.target === leadDetailsModal) {
                    leadDetailsModal.classList.remove('active');
                    document.body.style.overflow = '';
                }
            });
        }

        // --- YENİ OFİS EKLEME MODAL VE FORM İŞLEMLERİ ---
        const addOfficeModal = document.getElementById('addOfficeModal');
        const openAddOfficeModalBtn = document.getElementById('openAddOfficeModalBtn');
        const closeAddOfficeModalBtn = document.getElementById('closeAddOfficeModalBtn');
        const addOfficeForm = document.getElementById('addOfficeForm');

        if (openAddOfficeModalBtn && addOfficeModal) {
            openAddOfficeModalBtn.addEventListener('click', () => {
                addOfficeModal.classList.add('active');
                document.body.style.overflow = 'hidden';
            });
        }

        const closeAddOfficeModal = () => {
            if (addOfficeModal) {
                addOfficeModal.classList.remove('active');
                document.body.style.overflow = '';
                if (addOfficeForm) addOfficeForm.reset();
            }
        };

        if (closeAddOfficeModalBtn) {
            closeAddOfficeModalBtn.addEventListener('click', closeAddOfficeModal);
        }

        if (addOfficeModal) {
            addOfficeModal.addEventListener('click', (e) => {
                if (e.target === addOfficeModal) {
                    closeAddOfficeModal();
                }
            });
        }

        if (addOfficeForm) {
            addOfficeForm.addEventListener('submit', async (e) => {
                e.preventDefault();

                const formData = new FormData(addOfficeForm);
                const data = {};
                formData.forEach((value, key) => {
                    data[key] = value;
                });

                const submitBtn = addOfficeForm.querySelector('button[type="submit"]');
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Kaydediliyor...';
                submitBtn.disabled = true;

                try {
                    const res = await fetch('/api/offices/register', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(data)
                    });
                    const result = await res.json();

                    if (result.success) {
                        alert(`Yeni emlak ofisi başarıyla kaydedildi!\n\nOfis Adı: ${result.office.name}\nB2B Erişim Kodu: ${result.office.code}`);
                        closeAddOfficeModal();
                        officesCache = null;
                        fetchAndRenderOffices();
                    } else {
                        alert(result.error || "Ofis kaydedilirken bir hata oluştu.");
                    }
                } catch (err) {
                    console.error("Ofis kayıt isteği hatası:", err);
                    alert("Sunucuyla bağlantı kurulamadı.");
                } finally {
                    submitBtn.innerHTML = originalText;
                    submitBtn.disabled = false;
                }
            });
        }

        // Edit Office Modal Controls
        const editOfficeModal = document.getElementById('editOfficeModal');
        const closeEditOfficeModalBtn = document.getElementById('closeEditOfficeModalBtn');
        const editOfficeForm = document.getElementById('editOfficeForm');

        const closeEditOfficeModal = () => {
            if (editOfficeModal) {
                editOfficeModal.classList.remove('active');
                document.body.style.overflow = '';
                if (editOfficeForm) editOfficeForm.reset();
            }
        };

        if (closeEditOfficeModalBtn) {
            closeEditOfficeModalBtn.addEventListener('click', closeEditOfficeModal);
        }

        if (editOfficeModal) {
            editOfficeModal.addEventListener('click', (e) => {
                if (e.target === editOfficeModal) {
                    closeEditOfficeModal();
                }
            });
        }

        if (editOfficeForm) {
            editOfficeForm.addEventListener('submit', async (e) => {
                e.preventDefault();

                const formData = new FormData(editOfficeForm);
                const data = {};
                formData.forEach((value, key) => {
                    data[key] = value;
                });

                const submitBtn = editOfficeForm.querySelector('button[type="submit"]');
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Kaydediliyor...';
                submitBtn.disabled = true;

                try {
                    const res = await fetch('/api/offices/update', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(data)
                    });
                    const result = await res.json();

                    if (result.success) {
                        alert("Emlak ofisi başarıyla güncellendi!");
                        closeEditOfficeModal();
                        officesCache = null;
                        fetchAndRenderOffices();
                    } else {
                        alert(result.error || "Ofis güncellenirken bir hata oluştu.");
                    }
                } catch (err) {
                    console.error("Ofis güncelleme isteği hatası:", err);
                    alert("Sunucuyla bağlantı kurulamadı.");
                } finally {
                    submitBtn.innerHTML = originalText;
                    submitBtn.disabled = false;
                }
            });
        }

        // --- SÖZLEŞMELER MODAL VE VERİ İŞLEMLERİ (ADMIN) ---
        const addContractModal = document.getElementById('addContractModal');
        const openAddContractModalBtn = document.getElementById('openAddContractModalBtn');
        const closeAddContractModalBtn = document.getElementById('closeAddContractModalBtn');
        const addContractForm = document.getElementById('addContractForm');
        const acOfficeSelect = document.getElementById('acOfficeSelect');

        if (openAddContractModalBtn && addContractModal) {
            openAddContractModalBtn.addEventListener('click', async () => {
                if (acOfficeSelect) {
                    acOfficeSelect.innerHTML = '<option value="">Yükleniyor...</option>';
                    try {
                        const res = await fetch('/api/offices');
                        const data = await res.json();
                        if (data.success && data.offices) {
                            acOfficeSelect.innerHTML = '<option value="all">Tüm Ofisler & Danışmanlar (Genel)</option>';
                            data.offices.forEach(office => {
                                const option = document.createElement('option');
                                option.value = office.id;
                                option.textContent = `${office.name} (${office.region})`;
                                acOfficeSelect.appendChild(option);
                            });
                        } else {
                            acOfficeSelect.innerHTML = '<option value="">Ofisler yüklenemedi</option>';
                        }
                    } catch (err) {
                        console.error("Ofis listesi çekilirken hata:", err);
                        acOfficeSelect.innerHTML = '<option value="">Bağlantı hatası</option>';
                    }
                }
                addContractModal.classList.add('active');
                document.body.style.overflow = 'hidden';
            });
        }

        const closeAddContractModal = () => {
            if (addContractModal) {
                addContractModal.classList.remove('active');
                document.body.style.overflow = '';
                if (addContractForm) addContractForm.reset();
            }
        };

        if (closeAddContractModalBtn) {
            closeAddContractModalBtn.addEventListener('click', closeAddContractModal);
        }

        if (addContractModal) {
            addContractModal.addEventListener('click', (e) => {
                if (e.target === addContractModal) {
                    closeAddContractModal();
                }
            });
        }

        if (addContractForm) {
            addContractForm.addEventListener('submit', async (e) => {
                e.preventDefault();

                const formData = new FormData(addContractForm);
                const data = {};
                formData.forEach((value, key) => {
                    data[key] = value;
                });

                const submitBtn = addContractForm.querySelector('button[type="submit"]');
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Yükleniyor...';
                submitBtn.disabled = true;

                try {
                    const res = await fetch('/api/contracts/add', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(data)
                    });
                    const result = await res.json();

                    if (result.success) {
                        alert("Yeni sözleşme başarıyla yüklendi ve yayınlandı!");
                        closeAddContractModal();
                        b2bContractsCache = null;
                        fetchAndRenderContractsAdmin();
                    } else {
                        alert(result.error || "Sözleşme yüklenirken bir hata oluştu.");
                    }
                } catch (err) {
                    console.error("Sözleşme yükleme hatası:", err);
                    alert("Sunucuyla bağlantı kurulamadı.");
                } finally {
                    submitBtn.innerHTML = originalText;
                    submitBtn.disabled = false;
                }
            });
        }

        async function fetchAndRenderContractsAdmin() {
            const tableBody = document.getElementById('contractsTableBody');
            if (tableBody && !b2bContractsCache) {
                tableBody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Yükleniyor...</td></tr>';
            }
            if (b2bContractsCache && officesCache) {
                renderContractsAdmin(b2bContractsCache, officesCache);
            }
            if (contractsFetchController) {
                contractsFetchController.abort();
            }
            contractsFetchController = new AbortController();
            const { signal } = contractsFetchController;

            try {
                if (!officesCache) {
                    const officesRes = await fetch('/api/offices', { signal });
                    const officesData = await officesRes.json();
                    officesCache = (officesData.success && officesData.offices) ? officesData.offices : [];
                }
                const response = await fetch('/api/contracts', { signal });
                const result = await response.json();
                if (result.success && result.contracts) {
                    const isChanged = JSON.stringify(b2bContractsCache) !== JSON.stringify(result.contracts);
                    b2bContractsCache = result.contracts;
                    if (isChanged || !document.getElementById('contractsTableBody')?.children.length) {
                        renderContractsAdmin(b2bContractsCache, officesCache);
                    }
                }
            } catch (error) {
                if (error.name === 'AbortError') return;
                console.error("Sözleşmeler yüklenirken hata oluştu:", error);
            }
        }

                applyInvestorContractsFilterAndRender = () => {
            if (investorContractsCache) {
                renderPendingInvestorContracts(investorContractsCache, vestaInfoCache);
            }
        };

        async function fetchAndRenderPendingInvestorContracts() {
            const tableBody = document.getElementById('pendingInvestorContractsTableBody');
            if (!tableBody) return;
            if (!investorContractsCache) {
                tableBody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:20px;"><i class="fa-solid fa-spinner fa-spin"></i> Yükleniyor...</td></tr>';
            }
            try {
                const res = await fetch('/api/investor-contracts/all?t=' + Date.now());
                const data = await res.json();
                if (data.success && data.assignments) {
                    investorContractsCache = data.assignments;
                    vestaInfoCache = data.vestaInfo;
                    applyInvestorContractsFilterAndRender();
                } else {
                    if (!investorContractsCache) {
                        tableBody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:20px; color:#E74C3C;">Veriler yüklenemedi.</td></tr>';
                    }
                }
            } catch (err) {
                console.error("Yatırımcı sözleşmeleri yüklenirken hata:", err);
                if (!investorContractsCache) {
                    tableBody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:20px; color:#E74C3C;">Ağ hatası oluştu.</td></tr>';
                }
            }
        }

        function renderPendingInvestorContracts(list, vestaInfo) {
            const tableBody = document.getElementById('pendingInvestorContractsTableBody');
            if (!tableBody) return;
            tableBody.innerHTML = '';

            function isApproved(c) {
                const status = (c.status || '').trim().toLowerCase();
                return status === 'yürürlükte' || 
                       status === 'yururlukte' || 
                       status === 'aktif' || 
                       status === 'active' || 
                       status === 'approved' || 
                       c.adminApproved === true || 
                       c.adminApproved === 'true';
            }

            function isExpired(c) {
                const status = (c.status || '').trim().toLowerCase();
                
                if (status === 'süresi geçti' || 
                    status === 'suresi gecti' || 
                    status === 'iptal edildi' || 
                    status === 'iptal' || 
                    status === 'cancel' || 
                    status === 'expired') {
                    return true;
                }
                
                if (!c.assignDate || c.assignDate === '-') return false;
                const parts = c.assignDate.split('.');
                if (parts.length !== 3) return false;
                const day = parseInt(parts[0], 10);
                const month = parseInt(parts[1], 10) - 1;
                const year = parseInt(parts[2], 10);
                if (isNaN(day) || isNaN(month) || isNaN(year)) return false;
                
                const assignDate = new Date(year, month, day);
                
                const durationStr = c.parameters && c.parameters.duration ? c.parameters.duration : '';
                let months = 6;
                const str = durationStr.toLowerCase();
                if (str.includes('2 yıl') || str.includes('2 yil')) {
                    months = 24;
                } else if (str.includes('1 yıl') || str.includes('1 yil')) {
                    months = 12;
                } else if (str.includes('12 ay')) {
                    months = 12;
                } else if (str.includes('6 ay')) {
                    months = 6;
                } else if (str.includes('3 ay')) {
                    months = 3;
                } else {
                    const t = (c.type || '').toLowerCase();
                    if (t.includes('gösterme') || t.includes('gosterme')) months = 24;
                    if (t.includes('kira')) months = 12;
                    if (t.includes('franchise') || t.includes('ortaklık') || t.includes('ortaklik')) months = 12;
                    if (t.includes('satış') || t.includes('satis')) months = 3;
                }
                
                const expiryDate = new Date(assignDate);
                expiryDate.setMonth(expiryDate.getMonth() + months);
                
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                expiryDate.setHours(0, 0, 0, 0);
                
                const isDatePassed = expiryDate < today;
                
                return isDatePassed && !isApproved(c);
            }

            // Display all contracts (flat list) and sort if requested
            let filtered = [...list];
            
            function getContractStatusText(c) {
                if (isExpired(c)) {
                    const statusLower = (c.status || '').trim().toLowerCase();
                    return (statusLower === 'iptal edildi' || statusLower === 'iptal') ? 'İptal Edildi' : 'Süresi Geçti';
                }
                if (isApproved(c)) {
                    return 'Yürürlükte';
                }
                return c.status || 'Bilinmiyor';
            }

            // Dynamically set select value
            const selectEl = document.getElementById('statusFilterSelect');
            if (selectEl) {
                selectEl.value = investorContractStatusFilter;
            }

            // Filter by status if not 'all'
            if (investorContractStatusFilter !== 'all') {
                filtered = filtered.filter(c => {
                    const statusText = getContractStatusText(c);
                    if (investorContractStatusFilter === 'pending-approval') {
                        return statusText === 'Yönetici Onayı Bekliyor' ||
                               statusText === 'Ofis İmzası Bekleniyor' ||
                               statusText === 'Yatırımcı İmzası Bekleniyor';
                    }
                    if (investorContractStatusFilter === 'ceo-pending') {
                        return statusText === 'Yönetici Onayı Bekliyor';
                    }
                    if (investorContractStatusFilter === 'approved') {
                        return statusText === 'Yürürlükte';
                    }
                    if (investorContractStatusFilter === 'expired') {
                        return statusText === 'Süresi Geçti' || statusText === 'İptal Edildi';
                    }
                    if (investorContractStatusFilter === 'office-pending') {
                        return statusText === 'Ofis İmzası Bekleniyor';
                    }
                    if (investorContractStatusFilter === 'investor-pending') {
                        return statusText === 'Yatırımcı İmzası Bekleniyor';
                    }
                    return true;
                });
            }

            if (investorContractSortOrder === 'asc') {
                filtered.sort((a, b) => getContractStatusText(a).localeCompare(getContractStatusText(b), 'tr'));
            } else if (investorContractSortOrder === 'desc') {
                filtered.sort((a, b) => getContractStatusText(b).localeCompare(getContractStatusText(a), 'tr'));
            }

            // Dynamically update the sorting header icon
            const sortBtn = document.getElementById('sortInvestorContractsBtn');
            if (sortBtn) {
                const icon = sortBtn.querySelector('i');
                if (icon) {
                    if (investorContractSortOrder === 'asc') {
                        icon.className = 'fa-solid fa-sort-up';
                        icon.style.opacity = '1';
                    } else if (investorContractSortOrder === 'desc') {
                        icon.className = 'fa-solid fa-sort-down';
                        icon.style.opacity = '1';
                    } else {
                        icon.className = 'fa-solid fa-sort';
                        icon.style.opacity = '0.8';
                    }
                }
            }

            if (filtered.length === 0) {
                tableBody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:30px; color:var(--text-dark); font-style:italic;">Gösterilecek yatırımcı sözleşmesi bulunmamaktadır.</td></tr>`;
                return;
            }

            filtered.forEach(c => {
                const tr = document.createElement('tr');
                
                // Status badge styling and row class mapping
                let badgeClass = 'status-badge-pending';
                let rowClass = 'contract-row-pending';
                let icon = 'fa-hourglass-half';
                
                const statusLower = (c.status || '').trim().toLowerCase();
                const isApprovedVal = isApproved(c);
                const isExpiredVal = isExpired(c);
                let displayText = c.status;
                
                if (isExpiredVal) {
                    badgeClass = 'status-badge-expired';
                    rowClass = 'contract-row-expired';
                    icon = 'fa-calendar-times';
                    displayText = (statusLower === 'iptal edildi' || statusLower === 'iptal') ? 'İptal Edildi' : 'Süresi Geçti';
                } else if (isApprovedVal) {
                    badgeClass = 'status-badge-approved';
                    rowClass = 'contract-row-approved';
                    icon = 'fa-circle-check';
                    displayText = 'Yürürlükte';
                } else if (statusLower === 'yatırımcı imzası bekleniyor' || statusLower === 'yatirimci imzasi bekleniyor') {
                    icon = 'fa-signature';
                } else if (statusLower === 'ofis imzası bekleniyor' || statusLower === 'ofis imzasi bekleniyor') {
                    icon = 'fa-building';
                }
                
                tr.className = rowClass;
                const badgeHTML = `<span class="${badgeClass}"><i class="fa-solid ${icon}" style="margin-right:4px;"></i>${displayText}</span>`;

                // Actions: if status is CEO pending approval, show "Onayla" button, otherwise show "Görüntüle" button
                let actionBtnHTML = '';
                if (c.status === 'Yönetici Onayı Bekleniyor') {
                    actionBtnHTML = `
                        <button class="btn btn-primary btn-sm approve-contract-ceo-btn" data-contract-id="${c.contractId}" data-member-id="${c.memberId}" style="padding:6px 12px; font-size:0.72rem; background:linear-gradient(135deg, #2ECC71, #27AE60);">
                            <i class="fa-solid fa-circle-check" style="margin-right:4px;"></i>Onayla
                        </button>
                    `;
                } else {
                    actionBtnHTML = `
                        <button class="btn btn-secondary btn-sm view-ceo-investor-contract-btn" data-contract-id="${c.contractId}" data-member-id="${c.memberId}" style="padding:6px 12px; font-size:0.72rem;">
                            <i class="fa-solid fa-eye" style="margin-right:4px;"></i>Görüntüle
                        </button>
                    `;
                }

                tr.innerHTML = `
                    <td><strong>#${c.contractId}</strong></td>
                    <td><strong>${c.memberName}</strong><br><span style="font-size:0.72rem; color:var(--text-dark);">${c.memberEmail}</span></td>
                    <td><strong>${c.title}</strong></td>
                    <td><span class="lead-badge kurumsal" style="font-size:0.7rem;">${c.type}</span></td>
                    <td><span style="font-size:0.75rem; font-weight:600; color:var(--primary-color);">${c.signatureFlow}-Aşamalı</span></td>
                    <td><span style="font-size:0.75rem; color:#fff;">${c.assignedByOfficeName || 'Admin / Merkez'}</span></td>
                    <td>${c.assignDate}</td>
                    <td>${badgeHTML}</td>
                    <td>
                        ${actionBtnHTML}
                    </td>
                `;

                // Bind approve listener
                const approveBtn = tr.querySelector('.approve-contract-ceo-btn');
                if (approveBtn) {
                    approveBtn.addEventListener('click', async (e) => {
                        const btn = e.currentTarget;
                        const contractId = btn.getAttribute('data-contract-id');
                        const memberId = btn.getAttribute('data-member-id');
                        const defaultName = (vestaInfo && vestaInfo.authorizedPerson) || "Mahmutcan Özyurt";
                        const defaultTitle = (vestaInfo && vestaInfo.authorizedTitle) || "Yönetim Kurulu Başkanı & CEO";
                        const ceoName = prompt("Sözleşmeyi onaylayan yönetici/CEO ismi giriniz:", defaultName);
                        if (!ceoName) return;

                        btn.disabled = true;
                        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Onaylanıyor...';

                        try {
                            const res = await fetch(`/api/investor-contracts/${contractId}/admin-approve`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ memberId, adminName: ceoName, adminTitle: defaultTitle })
                            });
                            const data = await res.json();
                            if (data.success) {
                                alert("Sözleşme CEO tarafından başarıyla onaylandı ve YÜRÜRLÜĞE GİRDİ!");
                                investorContractsCache = null;
                                fetchAndRenderPendingInvestorContracts();
                            } else {
                                alert(data.error || "Onaylama başarısız.");
                                btn.disabled = false;
                                btn.innerHTML = '<i class="fa-solid fa-circle-check" style="margin-right:4px;"></i>Onayla';
                            }
                        } catch (err) {
                            alert("Bağlantı hatası oluştu.");
                            btn.disabled = false;
                            btn.innerHTML = '<i class="fa-solid fa-circle-check" style="margin-right:4px;"></i>Onayla';
                        }
                    });
                }

                // Bind view listener
                const viewBtn = tr.querySelector('.view-ceo-investor-contract-btn');
                if (viewBtn) {
                    viewBtn.addEventListener('click', (e) => {
                        const contractId = e.currentTarget.getAttribute('data-contract-id');
                        const memberId = e.currentTarget.getAttribute('data-member-id');
                        const currentList = investorContractsCache || [];
                        const assignment = currentList.find(a => a.contractId === contractId && a.memberId === memberId);
                        if (assignment) {
                            const contract = {
                                id: assignment.contractId,
                                title: assignment.title,
                                type: assignment.type,
                                content: assignment.content,
                                status: assignment.status,
                                date: assignment.date
                            };
                            window.showContractDetailsModal(contract, assignment, vestaInfo);
                        }
                    });
                }

                tableBody.appendChild(tr);
            });
        }

        function renderContractsAdmin(contractsList, officesList = []) {
            const tableBody = document.getElementById('contractsTableBody');
            if (!tableBody) return;
            tableBody.innerHTML = '';

            // Filter out B2B default stock templates
            let filtered = (contractsList || []).filter(c => !c.id.startsWith('CON-TR-'));

            // Filter by selected tab category
            if (b2bContractFilter === 'pending') {
                filtered = filtered.filter(c => c.status === 'Onay Bekliyor');
            } else if (b2bContractFilter === 'approved') {
                filtered = filtered.filter(c => c.status === 'Yürürlükte' || c.status === 'Aktif');
            } else if (b2bContractFilter === 'expired') {
                filtered = filtered.filter(c => c.status === 'Süresi Geçti');
            }

            if (filtered.length === 0) {
                let emptyMsg = 'Gösterilecek sözleşme bulunmamaktadır.';
                if (b2bContractFilter === 'pending') emptyMsg = 'Onay bekleyen B2B sözleşmesi bulunmamaktadır.';
                else if (b2bContractFilter === 'approved') emptyMsg = 'Onaylanmış (Yürürlükte) B2B sözleşmesi bulunmamaktadır.';
                else if (b2bContractFilter === 'expired') emptyMsg = 'Süresi geçmiş B2B sözleşmesi bulunmamaktadır.';
                tableBody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:30px; color:var(--text-dark); font-style:italic;">${emptyMsg}</td></tr>`;
                return;
            }

            tableBody.contractsData = contractsList;
            const fragment = document.createDocumentFragment();

            filtered.forEach(contract => {
                const tr = document.createElement('tr');
                let statusBadge = '';
                if (contract.status === 'Yürürlükte') {
                    statusBadge = `<span class="lead-badge kurumsal" style="background-color: rgba(46, 204, 113, 0.15); color: #2ECC71; border: 1px solid rgba(46, 204, 113, 0.2); font-weight:600;">Yürürlükte</span>`;
                } else {
                    statusBadge = `<span class="lead-badge" style="background-color: rgba(241, 196, 15, 0.15); color: #F1C40F; border: 1px solid rgba(241, 196, 15, 0.2); font-weight:600;">Onay Bekliyor</span>`;
                }

                // Render atanan ofis select options
                let selectOptions = `<option value="all" ${contract.officeId === 'all' ? 'selected' : ''}>Tüm Ofisler (Genel)</option>`;
                officesList.forEach(office => {
                    const selected = contract.officeId === office.id ? 'selected' : '';
                    selectOptions += `<option value="${office.id}" ${selected}>${office.name}</option>`;
                });

                const atananOfisDisplay = contract.officeId === 'all'
                    ? `<span style="font-size:0.75rem; color:var(--text-dark); font-style:italic;">Tüm Ofisler (Genel)</span>`
                    : `<span style="background-color:rgba(15, 118, 110, 0.15); color:var(--primary-color); font-size:0.75rem; padding:4px 8px; border-radius:4px; font-weight:600;">${contract.officeName}</span>`;

                tr.innerHTML = `
                    <td><strong>#${contract.id}</strong></td>
                    <td>${contract.title}</td>
                    <td><span style="background-color:rgba(15, 118, 110, 0.15); color:var(--primary-color); font-size:0.75rem; padding:4px 8px; border-radius:4px; font-weight:600;">${contract.type}</span></td>
                    <td>${contract.date}</td>
                    <td>${contract.signDate || '-'}</td>
                    <td>${statusBadge}</td>
                    <td id="contract-office-cell-${contract.id}">${atananOfisDisplay}</td>
                    <td>
                        <div style="display: flex; gap: 8px; align-items: center;">
                            <select class="office-select" id="contract-office-select-${contract.id}" style="padding: 6px 10px; border-radius: 4px; border: 1px solid var(--border-color); background-color: var(--card-bg); color: #FFFFFF; font-size: 0.75rem; max-width: 150px;">
                                ${selectOptions}
                            </select>
                            <button class="btn btn-primary btn-sm assign-contract-btn" data-contract-id="${contract.id}" style="padding: 6px 12px; font-size: 0.7rem;">
                                Ata
                            </button>
                        </div>
                    </td>
                    <td>
                        <button class="btn btn-secondary btn-sm view-contract-btn" data-contract-id="${contract.id}" style="padding: 6px 12px; font-size: 0.7rem;">
                            Görüntüle
                        </button>
                    </td>
                `;
                fragment.appendChild(tr);
            });

            tableBody.appendChild(fragment);

            if (!tableBody.dataset.listenerAttached) {
                tableBody.dataset.listenerAttached = 'true';
                tableBody.addEventListener('click', async (e) => {
                    const viewBtn = e.target.closest('.view-contract-btn');
                    if (viewBtn) {
                        const contractId = viewBtn.getAttribute('data-contract-id');
                        const currentList = tableBody.contractsData || [];
                        const contract = currentList.find(c => c.id === contractId);
                        if (contract) {
                            showContractDetailsModal(contract);
                        }
                    }

                    const assignBtn = e.target.closest('.assign-contract-btn');
                    if (assignBtn) {
                        const contractId = assignBtn.getAttribute('data-contract-id');
                        const selectEl = document.getElementById(`contract-office-select-${contractId}`);
                        const selectedOfficeId = selectEl.value;

                        assignBtn.disabled = true;
                        assignBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';

                        try {
                            const res = await fetch('/api/contracts/assign', {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json'
                                },
                                body: JSON.stringify({ contractId, officeId: selectedOfficeId })
                            });
                            const result = await res.json();
                            if (result.success) {
                                alert("Sözleşme ataması başarıyla güncellendi!");
                                b2bContractsCache = null;
                                fetchAndRenderContractsAdmin();
                            } else {
                                alert(result.error || "Atama yapılırken hata oluştu.");
                                assignBtn.disabled = false;
                                assignBtn.innerHTML = 'Ata';
                            }
                        } catch (err) {
                            console.error("Sözleşme atama hatası:", err);
                            alert("İletişim hatası oluştu.");
                            assignBtn.disabled = false;
                            assignBtn.innerHTML = 'Ata';
                        }
                    }
                });
            }
        }

        // Sayfa yüklendiğinde ilk veri çekimini yap
        fetchAndRenderLeads();
    }

    // ==========================================
    // 12B. B2B AGENCY DASHBOARD INTERACTION LOGIC
    // ==========================================
    if (isAgencyPage) {
        // Sidebar Logo navigation
        const sidebarLogo = document.getElementById('sidebarLogo');
        if (sidebarLogo) {
            sidebarLogo.addEventListener('click', (e) => {
                e.preventDefault();
                const overviewLink = document.querySelector('.sidebar-link[data-tab="overview"]');
                if (overviewLink) {
                    overviewLink.click();
                }
            });
        }

        const storedAgencyName = sessionStorage.getItem('b2bAgencyName');
        const storedUserName = sessionStorage.getItem('b2bUserName');
        const storedUserRole = sessionStorage.getItem('b2bUserRole');
        const isOwner = sessionStorage.getItem('b2bIsOwner') !== 'false';

        const agencyNameEl = document.getElementById('agencyNameText');
        const agencyRoleEl = document.getElementById('agencyRoleText');

        if (agencyNameEl) {
            agencyNameEl.textContent = storedUserName || storedAgencyName || 'Altın Ortak Acente';
        }
        if (agencyRoleEl) {
            const roleName = storedUserRole || 'Vesta Partner';
            const officeName = storedAgencyName && storedUserName !== storedAgencyName ? ` (${storedAgencyName})` : '';
            agencyRoleEl.innerHTML = `<span class="status-dot" style="background-color: #F1C40F;"></span> ${roleName}${officeName}`;
        }

        // Hide "Ofis Profesyonelleri" menu if not the owner
        const sidebarLinkPro = document.getElementById('sidebarLinkProfessionals');
        if (sidebarLinkPro && !isOwner) {
            sidebarLinkPro.style.display = 'none';
        }

        // Tab Navigation switching
        const sidebarLinks = document.querySelectorAll('.dashboard-sidebar .sidebar-link');
        const sections = document.querySelectorAll('.dashboard-section');
        const dashboardPageTitle = document.getElementById('dashboardPageTitle');

        sidebarLinks.forEach(link => {
            if (link.classList.contains('return-investor') || link.id === 'themeToggleBtn' || link.id === 'logoutBtn') return;

            link.addEventListener('click', (e) => {
                e.preventDefault();

                // Remove active class from all links
                sidebarLinks.forEach(l => l.classList.remove('active'));
                // Add active class to clicked link
                link.classList.add('active');

                const tabName = link.getAttribute('data-tab');
                
                // Toggle sections visibility
                sections.forEach(sec => {
                    sec.classList.remove('active');
                });
                const targetSec = document.getElementById(`sec-${tabName}`);
                if (targetSec) {
                    targetSec.classList.add('active');
                }

                // Update title
                if (dashboardPageTitle) {
                    if (tabName === 'overview') {
                        dashboardPageTitle.textContent = 'Acente Genel Bakış';
                    } else if (tabName === 'listings') {
                        dashboardPageTitle.textContent = 'Ortak Satış Havuzu (Paylaşılan Portföy)';
                    } else if (tabName === 'submit') {
                        dashboardPageTitle.textContent = 'Yeni Mülk Kaydı & Bildirimi';
                    } else if (tabName === 'finance') {
                        dashboardPageTitle.textContent = 'Acente Komisyon Hakedişleri';
                    } else if (tabName === 'assigned-investors') {
                        dashboardPageTitle.textContent = 'Atanan Yatırımcılar';
                        fetchAndRenderAssignedInvestors();
                    } else if (tabName === 'office-professionals') {
                        if (!isOwner) {
                            alert("Bu alana yalnızca ofis yöneticisi erişebilir.");
                            return;
                        }
                        dashboardPageTitle.textContent = 'Ofis Profesyonelleri';
                        fetchAndRenderOfficeEmployees();
                    } else if (tabName === 'contracts') {
                        dashboardPageTitle.textContent = 'B2B Sözleşmeler & Protokoller';
                        fetchAndRenderContractsAgency();
                        fetchAndRenderAssignedInvestorContractsAgency();
                    }
                }

                // Auto-close sidebar on mobile
                const sidebar = document.getElementById('dashboardSidebar');
                if (sidebar) {
                    sidebar.classList.remove('active');
                }
            });
        });

        // Mobile Sidebar Drawer Toggle
        const mobileToggle = document.getElementById('mobileSidebarToggle');
        const sidebar = document.getElementById('dashboardSidebar');

        if (mobileToggle && sidebar) {
            mobileToggle.addEventListener('click', () => {
                sidebar.classList.toggle('active');
            });

            // Close sidebar when clicking outside of it on mobile
            document.addEventListener('click', (e) => {
                if (!sidebar.contains(e.target) && !mobileToggle.contains(e.target) && sidebar.classList.contains('active')) {
                    sidebar.classList.remove('active');
                }
            });
        }

        // Handle desktop 'Yeni Mülk Kaydı Yap' buttons to switch tabs to submit form
        const openSubmitBtns = document.querySelectorAll('.open-agency-submit-btn');
        openSubmitBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const submitLink = document.querySelector('.sidebar-link[data-tab="submit"]');
                if (submitLink) submitLink.click();
            });
        });

        // Agency Property Submission
        const agencySubmitForm = document.getElementById('agencySubmitForm');
        if (agencySubmitForm) {
            agencySubmitForm.addEventListener('submit', async (e) => {
                e.preventDefault();

                const formData = new FormData(agencySubmitForm);
                const data = {};
                formData.forEach((value, key) => {
                    if (key === 'price') {
                        data[key] = formatPriceCurrency(value);
                    } else {
                        data[key] = value;
                    }
                });

                const submitBtn = agencySubmitForm.querySelector('button[type="submit"]');
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gönderiliyor...';
                submitBtn.disabled = true;

                // Send email notification via local Express endpoint
                const agencyName = document.getElementById('agencyNameText')?.textContent?.trim() || 'Altın Ortak Acente';
                const emailSent = await sendFormEmail(
                    agencyName,
                    'agency@vestaglobal.com',
                    '+90 532 999 8877',
                    `Yeni Acente Mülk Bildirimi (B2B) - ${agencyName}`,
                    data
                );

                submitBtn.innerHTML = originalText;
                submitBtn.disabled = false;

                if (emailSent) {
                    alert("Mülk kaydınız Vesta Global B2B havuzuna iletilmiştir. Uzman ekibimizin incelemesinin ardından portföy ortak havuzuna alınacaktır.");
                    agencySubmitForm.reset();
                    // Go back to overview or listings
                    const listingsLink = document.querySelector('.sidebar-link[data-tab="listings"]');
                    if (listingsLink) listingsLink.click();
                } else {
                    alert("Talebiniz iletilirken bir sorun oluştu. Lütfen tekrar deneyiniz.");
                }
            });
        }

        async function fetchAndRenderAssignedInvestors() {
            const storedAgencyName = sessionStorage.getItem('b2bAgencyName');
            const agencyName = storedAgencyName || document.getElementById('agencyNameText')?.textContent?.trim() || 'Altın Ortak Acente';
            const tableBody = document.getElementById('assignedInvestorsTableBody');
            if (!tableBody) return;
            tableBody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Yükleniyor...</td></tr>';
            
            if (assignedInvestorsFetchController) {
                assignedInvestorsFetchController.abort();
            }
            assignedInvestorsFetchController = new AbortController();
            const { signal } = assignedInvestorsFetchController;

            try {
                // Fetch office profile to get employees list
                const officeRes = await fetch(`/api/offices/profile?name=${encodeURIComponent(agencyName)}`, { signal });
                const officeData = await officeRes.json();
                const employees = (officeData.success && officeData.office) ? (officeData.office.employees || []) : [];

                const response = await fetch(`/api/members?officeName=${encodeURIComponent(agencyName)}`, { signal });
                let result = await response.json();

                if (result.success && result.members) {
                    tableBody.innerHTML = '';
                    
                    const isOwner = sessionStorage.getItem('b2bIsOwner') !== 'false';
                    const storedUserName = sessionStorage.getItem('b2bUserName');

                    // Filter members if the user is a consultant (not the owner)
                    let membersList = result.members;
                    if (!isOwner && storedUserName) {
                        membersList = membersList.filter(member => 
                            member.assignedEmployeeName && member.assignedEmployeeName.toLowerCase() === storedUserName.toLowerCase()
                        );
                    }

                    if (membersList.length === 0) {
                        tableBody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:30px;">Ofisinize atanmış kayıtlı yatırımcı bulunmamaktadır.</td></tr>`;
                        return;
                    }
                    const fragment = document.createDocumentFragment();
                    membersList.forEach(member => {
                        const tr = document.createElement('tr');
                        
                        // Create selector options
                        let selectOptions = `<option value="">Atanmamış</option>`;
                        employees.forEach(emp => {
                            const selected = member.assignedEmployeeId === emp.id ? 'selected' : '';
                            selectOptions += `<option value="${emp.id}" ${selected}>${emp.name} (${emp.role})</option>`;
                        });

                        tr.innerHTML = `
                            <td><strong>#${member.id}</strong></td>
                            <td><strong>${member.name}</strong></td>
                            <td>${member.email}</td>
                            <td>${member.phone}</td>
                            <td id="advisor-name-${member.id}" style="color: var(--primary-color); font-weight: 600;">${member.assignedEmployeeName || 'Atanmamış'}</td>
                            <td><span style="font-size:0.8rem; color:var(--text-dark);">${member.lastActive || '-'}</span></td>
                            <td>
                                <select class="form-select advisor-assign-select" data-member-id="${member.id}" style="background: var(--card-bg); color: #fff; border: 1px solid var(--border-color); padding: 4px 8px; border-radius: 4px; font-size: 0.75rem;">
                                    ${selectOptions}
                                </select>
                            </td>
                            <td>
                                <button class="btn btn-secondary btn-sm open-contract-assign-btn" data-member-id="${member.id}" data-member-name="${member.name}" style="padding:4px 10px; font-size:0.7rem;">
                                    <i class="fa-solid fa-file-signature" style="margin-right:4px;"></i>Sözleşme Ata
                                </button>
                            </td>
                        `;
                        
                        // Add change listener to selector
                        const selectEl = tr.querySelector('.advisor-assign-select');
                        selectEl.addEventListener('change', async (e) => {
                            const employeeId = e.target.value;
                            const memberId = e.target.getAttribute('data-member-id');
                            const textSpan = document.getElementById(`advisor-name-${memberId}`);
                            
                            try {
                                const assignRes = await fetch('/api/members/assign-advisor', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ memberId, employeeId })
                                });
                                const assignData = await assignRes.json();
                                if (assignData.success) {
                                    if (textSpan) {
                                        textSpan.textContent = assignData.member.assignedEmployeeName || 'Atanmamış';
                                    }
                                    // Flash color for success feedback
                                    tr.style.backgroundColor = 'rgba(46, 204, 113, 0.1)';
                                    setTimeout(() => { tr.style.backgroundColor = ''; }, 1000);
                                } else {
                                    alert(assignData.error || 'Atama başarısız oldu.');
                                    e.target.value = member.assignedEmployeeId || '';
                                }
                            } catch (err) {
                                console.error("Danışman atama hatası:", err);
                                alert('Bir ağ hatası oluştu: ' + (err.message || err));
                                e.target.value = member.assignedEmployeeId || '';
                            }
                        });

                        // Add contract assign modal trigger
                        tr.querySelector('.open-contract-assign-btn').addEventListener('click', () => {
                            window.openInvestorContractAssignModal(member.id, member.name, officeData.office?.id);
                        });

                        fragment.appendChild(tr);
                    });
                    tableBody.appendChild(fragment);
                }
            } catch (error) {
                if (error.name === 'AbortError') return;
                console.error("Atanan yatırımcılar yüklenirken hata:", error);
                tableBody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:30px; color:var(--accent-red);">Veriler yüklenirken bir hata oluştu.</td></tr>';
            }
        }

        async function fetchAndRenderOfficeEmployees() {
            const agencyName = storedAgencyName || 'Altın Ortak Acente';
            const tableBody = document.getElementById('officeEmployeesTableBody');
            const limitEl = document.getElementById('profHeadcountLimitEl');
            if (!tableBody) return;
            
            tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Yükleniyor...</td></tr>';
            
            if (employeesFetchController) {
                employeesFetchController.abort();
            }
            employeesFetchController = new AbortController();
            const { signal } = employeesFetchController;

            try {
                const response = await fetch(`/api/offices/profile?name=${encodeURIComponent(agencyName)}`, { signal });
                const result = await response.json();
                if (result.success && result.office) {
                    const office = result.office;
                    if (limitEl) {
                        limitEl.textContent = `${office.count} / ${office.limit}`;
                    }
                    tableBody.innerHTML = '';
                    if (!office.employees || office.employees.length === 0) {
                        tableBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:30px;">Kayıtlı çalışan bulunmamaktadır. Yeni çalışan kaydı oluşturabilirsiniz.</td></tr>`;
                        return;
                    }
                    const fragment = document.createDocumentFragment();
                    office.employees.forEach(emp => {
                        const tr = document.createElement('tr');
                        tr.innerHTML = `
                            <td><strong>${emp.name}</strong></td>
                            <td>${emp.email}</td>
                            <td>${emp.role}</td>
                            <td><code style="background: rgba(15, 118, 110, 0.15); padding: 4px 8px; border-radius: 4px; color: #0F766E; font-family: monospace;">${emp.code}</code></td>
                            <td><span style="font-size:0.8rem; color:var(--text-dark);">${emp.lastActive || '-'}</span></td>
                        `;
                        fragment.appendChild(tr);
                    });
                    tableBody.appendChild(fragment);
                } else {
                    tableBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:30px; color:var(--accent-red);">${result.error || 'Ofis profili alınamadı.'}</td></tr>`;
                }
            } catch (error) {
                if (error.name === 'AbortError') return;
                console.error("Ofis çalışanları yüklenirken hata:", error);
                tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:30px; color:var(--accent-red);">Veriler yüklenirken bir hata oluştu.</td></tr>';
            }
        }

        const addEmployeeForm = document.getElementById('addEmployeeForm');
        if (addEmployeeForm) {
            addEmployeeForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                
                const agencyName = storedAgencyName || 'Altın Ortak Acente';
                const name = document.getElementById('aeEmpName').value.trim();
                const email = document.getElementById('aeEmpEmail').value.trim();
                const role = document.getElementById('aeEmpRole').value.trim();
                
                if (!name || !email || !role) {
                    alert("Lütfen tüm alanları doldurunuz.");
                    return;
                }
                
                const submitBtn = addEmployeeForm.querySelector('button[type="submit"]');
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Kaydediliyor...';
                submitBtn.disabled = true;
                
                try {
                    const response = await fetch('/api/offices/add-employee', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            officeName: agencyName,
                            name,
                            email,
                            role
                        })
                    });
                    
                    const result = await response.json();
                    if (result.success) {
                        alert(`Yeni çalışan başarıyla kaydedildi!\n\nÇalışan: ${result.employee.name}\nB2B Giriş Kodu: ${result.employee.code}\n\nBu kod ile sisteme giriş yapabilir.`);
                        addEmployeeForm.reset();
                        fetchAndRenderOfficeEmployees();
                    } else {
                        alert(result.error || "Çalışan eklenirken bir hata oluştu.");
                    }
                } catch (error) {
                    console.error("Çalışan ekleme hatası:", error);
                    alert("Sunucuyla bağlantı kurulurken hata oluştu.");
                } finally {
                    submitBtn.innerHTML = originalText;
                    submitBtn.disabled = false;
                }
            });
        }

        // --- SÖZLEŞMELER ORTAK / ACENTE İŞLEMLERİ (AGENCY) ---
        window.onContractSigned = () => {
            fetchAndRenderContractsAgency();
            fetchAndRenderAssignedInvestorContractsAgency();
        };

                applyInvestorContractsFilterAndRenderAgency = () => {
            if (investorContractsCache) {
                const storedAgencyName = sessionStorage.getItem('b2bAgencyName');
                const storedOfficeId = sessionStorage.getItem('b2bOfficeId');
                const filtered = investorContractsCache.filter(a => {
                    const isAssignedByThisOffice = storedOfficeId && a.assignedByOfficeId?.toString() === storedOfficeId.toString();
                    const isInvestorOfThisOffice = storedOfficeId && a.memberAssignedOfficeId?.toString() === storedOfficeId.toString();
                    const isAssignedByNameThisOffice = storedAgencyName && a.assignedByOfficeName === storedAgencyName;
                    const isInvestorByNameThisOffice = storedAgencyName && a.memberAssignedOfficeName === storedAgencyName;
                    return isAssignedByThisOffice || isInvestorOfThisOffice || isAssignedByNameThisOffice || isInvestorByNameThisOffice;
                });
                renderAssignedInvestorContractsAgency(filtered, vestaInfoCache);
            }
        };

        async function fetchAndRenderAssignedInvestorContractsAgency() {
            const tableBody = document.getElementById('assignedInvestorContractsTableBody');
            if (!tableBody) return;

            if (!investorContractsCache) {
                tableBody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Yükleniyor...</td></tr>';
            }

            try {
                const response = await fetch('/api/investor-contracts/all?t=' + Date.now());
                const data = await response.json();

                if (data.success && data.assignments) {
                    investorContractsCache = data.assignments;
                    vestaInfoCache = data.vestaInfo;
                    applyInvestorContractsFilterAndRenderAgency();
                } else {
                    if (!investorContractsCache) {
                        tableBody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:30px; color:var(--accent-red);">Sözleşmeler yüklenemedi.</td></tr>';
                    }
                }
            } catch (error) {
                console.error("Yatırımcı sözleşmeleri yüklenirken hata:", error);
                if (!investorContractsCache) {
                    tableBody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:30px; color:var(--accent-red);">Sunucu hatası oluştu.</td></tr>';
                }
            }
        }

        function renderAssignedInvestorContractsAgency(list, vestaInfo) {
            const tableBody = document.getElementById('assignedInvestorContractsTableBody');
            if (!tableBody) return;
            tableBody.innerHTML = '';

            function isApproved(c) {
                const status = (c.status || '').trim().toLowerCase();
                return status === 'yürürlükte' || 
                       status === 'yururlukte' || 
                       status === 'aktif' || 
                       status === 'active' || 
                       status === 'approved' || 
                       c.adminApproved === true || 
                       c.adminApproved === 'true';
            }

            function isExpired(c) {
                const status = (c.status || '').trim().toLowerCase();
                
                if (status === 'süresi geçti' || 
                    status === 'suresi gecti' || 
                    status === 'iptal edildi' || 
                    status === 'iptal' || 
                    status === 'cancel' || 
                    status === 'expired') {
                    return true;
                }
                
                if (!c.assignDate || c.assignDate === '-') return false;
                const parts = c.assignDate.split('.');
                if (parts.length !== 3) return false;
                const day = parseInt(parts[0], 10);
                const month = parseInt(parts[1], 10) - 1;
                const year = parseInt(parts[2], 10);
                if (isNaN(day) || isNaN(month) || isNaN(year)) return false;
                
                const assignDate = new Date(year, month, day);
                
                const durationStr = c.parameters && c.parameters.duration ? c.parameters.duration : '';
                let months = 6;
                const str = durationStr.toLowerCase();
                if (str.includes('2 yıl') || str.includes('2 yil')) {
                    months = 24;
                } else if (str.includes('1 yıl') || str.includes('1 yil')) {
                    months = 12;
                } else if (str.includes('12 ay')) {
                    months = 12;
                } else if (str.includes('6 ay')) {
                    months = 6;
                } else if (str.includes('3 ay')) {
                    months = 3;
                } else {
                    const t = (c.type || '').toLowerCase();
                    if (t.includes('gösterme') || t.includes('gosterme')) months = 24;
                    if (t.includes('kira')) months = 12;
                    if (t.includes('franchise') || t.includes('ortaklık') || t.includes('ortaklik')) months = 12;
                    if (t.includes('satış') || t.includes('satis')) months = 3;
                }
                
                const expiryDate = new Date(assignDate);
                expiryDate.setMonth(expiryDate.getMonth() + months);
                
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                expiryDate.setHours(0, 0, 0, 0);
                
                const isDatePassed = expiryDate < today;
                
                return isDatePassed && !isApproved(c);
            }

            // Display all contracts (flat list) and sort if requested
            let filtered = [...list];
            
            function getContractStatusText(c) {
                if (isExpired(c)) {
                    const statusLower = (c.status || '').trim().toLowerCase();
                    return (statusLower === 'iptal edildi' || statusLower === 'iptal') ? 'İptal Edildi' : 'Süresi Geçti';
                }
                if (isApproved(c)) {
                    return 'Yürürlükte';
                }
                return c.status || 'Bilinmiyor';
            }

            // Dynamically set select value
            const selectElAgency = document.getElementById('statusFilterSelectAgency');
            if (selectElAgency) {
                selectElAgency.value = investorContractStatusFilter;
            }

            // Filter by status if not 'all'
            if (investorContractStatusFilter !== 'all') {
                filtered = filtered.filter(c => {
                    const statusText = getContractStatusText(c);
                    if (investorContractStatusFilter === 'pending-approval') {
                        return statusText === 'Yönetici Onayı Bekliyor' ||
                               statusText === 'Ofis İmzası Bekleniyor' ||
                               statusText === 'Yatırımcı İmzası Bekleniyor';
                    }
                    if (investorContractStatusFilter === 'ceo-pending') {
                        return statusText === 'Yönetici Onayı Bekliyor';
                    }
                    if (investorContractStatusFilter === 'approved') {
                        return statusText === 'Yürürlükte';
                    }
                    if (investorContractStatusFilter === 'expired') {
                        return statusText === 'Süresi Geçti' || statusText === 'İptal Edildi';
                    }
                    if (investorContractStatusFilter === 'office-pending') {
                        return statusText === 'Ofis İmzası Bekleniyor';
                    }
                    if (investorContractStatusFilter === 'investor-pending') {
                        return statusText === 'Yatırımcı İmzası Bekleniyor';
                    }
                    return true;
                });
            }

            if (investorContractSortOrder === 'asc') {
                filtered.sort((a, b) => getContractStatusText(a).localeCompare(getContractStatusText(b), 'tr'));
            } else if (investorContractSortOrder === 'desc') {
                filtered.sort((a, b) => getContractStatusText(b).localeCompare(getContractStatusText(a), 'tr'));
            }

            // Dynamically update the sorting header icon
            const sortBtnAgency = document.getElementById('sortInvestorContractsBtnAgency');
            if (sortBtnAgency) {
                const icon = sortBtnAgency.querySelector('i');
                if (icon) {
                    if (investorContractSortOrder === 'asc') {
                        icon.className = 'fa-solid fa-sort-up';
                        icon.style.opacity = '1';
                    } else if (investorContractSortOrder === 'desc') {
                        icon.className = 'fa-solid fa-sort-down';
                        icon.style.opacity = '1';
                    } else {
                        icon.className = 'fa-solid fa-sort';
                        icon.style.opacity = '0.8';
                    }
                }
            }

            if (filtered.length === 0) {
                tableBody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:30px; color:var(--text-dark); font-style:italic;">Ofisiniz tarafından atanmış bir yatırımcı sözleşmesi bulunmamaktadır.</td></tr>`;
                return;
            }

            tableBody.assignmentsData = filtered;
            tableBody.vestaInfo = vestaInfo;

            filtered.forEach(a => {
                const tr = document.createElement('tr');
                let statusBadge = '';
                let actionBtns = '';
                let rowClass = 'contract-row-pending';

                const statusLower = (a.status || '').trim().toLowerCase();
                const isApprovedVal = isApproved(a);
                const isExpiredVal = isExpired(a);

                if (isExpiredVal) {
                    const displayText = (statusLower === 'iptal edildi' || statusLower === 'iptal') ? 'İptal Edildi' : 'Süresi Geçti';
                    statusBadge = `<span class="status-badge-expired"><i class="fa-solid fa-calendar-times"></i>${displayText}</span>`;
                    rowClass = 'contract-row-expired';
                } else if (isApprovedVal) {
                    statusBadge = `<span class="status-badge-approved"><i class="fa-solid fa-circle-check"></i>Yürürlükte</span>`;
                    rowClass = 'contract-row-approved';
                } else {
                    let icon = 'fa-hourglass-half';
                    if (statusLower === 'yatırımcı imzası bekleniyor' || statusLower === 'yatirimci imzasi bekleniyor') {
                        icon = 'fa-signature';
                    } else if (statusLower === 'ofis imzası bekleniyor' || statusLower === 'ofis imzasi bekleniyor') {
                        icon = 'fa-building';
                    }
                    statusBadge = `<span class="status-badge-pending"><i class="fa-solid ${icon}"></i>${a.status}</span>`;
                    rowClass = 'contract-row-pending';
                }

                tr.className = rowClass;

                // Aksiyon butonları
                if (a.status === 'Ofis İmzası Bekleniyor') {
                    actionBtns = `
                        <button class="btn btn-success btn-sm sign-office-contract-btn" data-contract-id="${a.contractId}" data-member-id="${a.memberId}" style="padding:6px 12px; font-size:0.7rem; background:#2ECC71; border:none; margin-right:4px; color:#fff;">
                            <i class="fa-solid fa-signature" style="margin-right:4px;"></i>İmzala
                        </button>
                    `;
                }

                actionBtns += `
                    <button class="btn btn-secondary btn-sm view-assigned-investor-btn" data-contract-id="${a.contractId}" data-member-id="${a.memberId}" style="padding:6px 12px; font-size:0.7rem;">
                        <i class="fa-solid fa-eye" style="margin-right:4px;"></i>Görüntüle
                    </button>
                `;

                tr.innerHTML = `
                    <td><strong>#${a.contractId}</strong></td>
                    <td><strong>${a.memberName}</strong><br><span style="font-size:0.7rem; color:var(--text-dark);">${a.memberEmail}</span></td>
                    <td><strong>${a.title}</strong></td>
                    <td><span style="background-color:rgba(15, 118, 110, 0.15); color:var(--primary-color); font-size:0.75rem; padding:4px 8px; border-radius:4px; font-weight:600;">${a.type}</span></td>
                    <td><span style="font-size:0.75rem; color:#fff;">${a.assignedByName}</span></td>
                    <td>${a.assignDate}</td>
                    <td>${statusBadge}</td>
                    <td>
                        <div style="display:flex;">
                            ${actionBtns}
                        </div>
                    </td>
                `;
                tableBody.appendChild(tr);
            });

            // Event Listeners for sign and view buttons
            if (!tableBody.dataset.listenersAttached) {
                tableBody.dataset.listenersAttached = 'true';
                
                tableBody.addEventListener('click', async (e) => {
                    const signBtn = e.target.closest('.sign-office-contract-btn');
                    const viewBtn = e.target.closest('.view-assigned-investor-btn');

                    if (signBtn) {
                        const contractId = signBtn.getAttribute('data-contract-id');
                        const memberId = signBtn.getAttribute('data-member-id');
                        const storedUserName = sessionStorage.getItem('b2bUserName') || 'Acente Yetkilisi';
                        const signerName = prompt("İmzalayan Acente/Danışman adını giriniz:", storedUserName);
                        if (!signerName) return;

                        signBtn.disabled = true;
                        signBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> İmzalanıyor...';

                        try {
                            const res = await fetch('/api/investor-contracts/office-sign', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ memberId, contractId, signerName })
                            });
                            const result = await res.json();
                            if (result.success) {
                                alert("Sözleşme başarıyla imzalandı. Yatırımcı imza aşamasına geçildi.");
                                investorContractsCache = null;
                                fetchAndRenderAssignedInvestorContractsAgency();
                            } else {
                                alert(result.error || "İmzalama işlemi başarısız.");
                                signBtn.disabled = false;
                                signBtn.innerHTML = '<i class="fa-solid fa-signature" style="margin-right:4px;"></i>İmzala';
                            }
                        } catch (err) {
                            console.error(err);
                            alert("Bağlantı hatası.");
                            signBtn.disabled = false;
                            signBtn.innerHTML = '<i class="fa-solid fa-signature" style="margin-right:4px;"></i>İmzala';
                        }
                    }

                    if (viewBtn) {
                        const contractId = viewBtn.getAttribute('data-contract-id');
                        const memberId = viewBtn.getAttribute('data-member-id');
                        const currentList = investorContractsCache || [];
                        const assignment = currentList.find(a => a.contractId === contractId && a.memberId === memberId);
                        if (assignment) {
                            const contract = {
                                id: assignment.contractId,
                                title: assignment.title,
                                type: assignment.type,
                                content: assignment.content,
                                status: assignment.status,
                                date: assignment.date
                            };
                            window.showContractDetailsModal(contract, assignment, vestaInfoCache);
                        }
                    }
                });
            }
        }

        async function fetchAndRenderContractsAgency() {
            const officeName = storedAgencyName || 'Altın Ortak Acente';
            const tableBody = document.getElementById('contractsTableBody');
            if (!tableBody) return;

            if (b2bContractsCache) {
                const filtered = b2bContractsCache.filter(c => c.officeName === officeName || c.officeId === 'all');
                renderContractsAgency(filtered);
            } else {
                tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:30px;"><i class="fa-solid fa-spinner fa-spin"></i> Yükleniyor...</td></tr>';
            }

            if (contractsFetchController) {
                contractsFetchController.abort();
            }
            contractsFetchController = new AbortController();
            const { signal } = contractsFetchController;

            try {
                const response = await fetch(`/api/contracts?officeName=${encodeURIComponent(officeName)}`, { signal });
                const result = await response.json();
                if (result.success && result.contracts) {
                    const isChanged = JSON.stringify(b2bContractsCache) !== JSON.stringify(result.contracts);
                    b2bContractsCache = result.contracts;
                    if (isChanged || !document.getElementById('contractsTableBody')?.children.length) {
                        const filtered = result.contracts.filter(c => c.officeName === officeName || c.officeId === 'all');
                        renderContractsAgency(filtered);
                    }
                }
            } catch (error) {
                if (error.name === 'AbortError') return;
                console.error("Sözleşmeler yüklenirken hata:", error);
                if (!b2bContractsCache) {
                    tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:30px; color:var(--accent-red);">Sözleşmeler yüklenirken bir hata oluştu.</td></tr>';
                }
            }
        }

        function renderContractsAgency(contractsList) {
            const tableBody = document.getElementById('contractsTableBody');
            if (!tableBody) return;
            tableBody.innerHTML = '';

            // Filter out general B2B stock templates
            let filtered = (contractsList || []).filter(c => !c.id.startsWith('CON-TR-'));

            // Filter by selected tab category
            if (b2bContractFilter === 'pending') {
                filtered = filtered.filter(c => c.status === 'Onay Bekliyor');
            } else if (b2bContractFilter === 'approved') {
                filtered = filtered.filter(c => c.status === 'Yürürlükte' || c.status === 'Aktif');
            } else if (b2bContractFilter === 'expired') {
                filtered = filtered.filter(c => c.status === 'Süresi Geçti');
            }

            if (filtered.length === 0) {
                let emptyMsg = 'Ofisinize ait herhangi bir sözleşme bulunmamaktadır.';
                if (b2bContractFilter === 'pending') emptyMsg = 'Ofisinize ait onay bekleyen B2B sözleşmesi bulunmamaktadır.';
                else if (b2bContractFilter === 'approved') emptyMsg = 'Ofisinize ait onaylanmış B2B sözleşmesi bulunmamaktadır.';
                else if (b2bContractFilter === 'expired') emptyMsg = 'Ofisinize ait süresi geçmiş B2B sözleşmesi bulunmamaktadır.';
                tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:30px; color:var(--text-dark); font-style:italic;">${emptyMsg}</td></tr>`;
                return;
            }

            tableBody.contractsData = contractsList;
            const fragment = document.createDocumentFragment();

            filtered.forEach(contract => {
                const tr = document.createElement('tr');
                let statusBadge = '';
                let actionBtnText = 'Görüntüle';
                
                if (contract.status === 'Yürürlükte') {
                    statusBadge = `<span class="lead-badge kurumsal" style="background-color: rgba(46, 204, 113, 0.15); color: #2ECC71; border: 1px solid rgba(46, 204, 113, 0.2); font-weight:600;">Yürürlükte</span>`;
                } else {
                    statusBadge = `<span class="lead-badge" style="background-color: rgba(241, 196, 15, 0.15); color: #F1C40F; border: 1px solid rgba(241, 196, 15, 0.2); font-weight:600;">Onay Bekliyor</span>`;
                    actionBtnText = 'İmzala & Onayla';
                }

                tr.innerHTML = `
                    <td><strong>#${contract.id}</strong></td>
                    <td><strong>${contract.title}</strong></td>
                    <td><span style="background-color:rgba(15, 118, 110, 0.15); color:var(--primary-color); font-size:0.75rem; padding:4px 8px; border-radius:4px; font-weight:600;">${contract.type}</span></td>
                    <td>${contract.date}</td>
                    <td>${contract.signDate || '-'}</td>
                    <td>${statusBadge}</td>
                    <td>
                        <button class="btn btn-secondary btn-sm view-contract-btn" data-contract-id="${contract.id}" style="padding: 6px 12px; font-size: 0.7rem;">
                            ${actionBtnText}
                        </button>
                    </td>
                `;
                fragment.appendChild(tr);
            });

            tableBody.appendChild(fragment);

            if (!tableBody.dataset.listenerAttached) {
                tableBody.dataset.listenerAttached = 'true';
                tableBody.addEventListener('click', (e) => {
                    const viewBtn = e.target.closest('.view-contract-btn');
                    if (viewBtn) {
                        const contractId = viewBtn.getAttribute('data-contract-id');
                        const currentList = tableBody.contractsData || [];
                        const contract = currentList.find(c => c.id === contractId);
                        if (contract) {
                            showContractDetailsModal(contract);
                        }
                    }
                });
            }
        }
    }

    // ==========================================
    // 13. B2B CORPORATE LOGIN INTERACTION LOGIC
    // ==========================================
    const isLoginPage = document.body.classList.contains('login-body');

    if (isLoginPage) {
        const corpLoginForm = document.getElementById('corpLoginForm');
        const corpKeyLoginForm = document.getElementById('corpKeyLoginForm');
        const btnKeyLogin = document.getElementById('btnKeyLogin');
        const btnEmailLogin = document.getElementById('btnEmailLogin');

        // Form switching
        if (btnKeyLogin && btnEmailLogin && corpLoginForm && corpKeyLoginForm) {
            btnKeyLogin.addEventListener('click', () => {
                corpLoginForm.style.display = 'none';
                corpKeyLoginForm.style.display = 'block';
            });

            btnEmailLogin.addEventListener('click', () => {
                corpKeyLoginForm.style.display = 'none';
                corpLoginForm.style.display = 'block';
            });
        }

        // Email login submit — sunucu tarafında doğrulanır (bcrypt + JWT)
        if (corpLoginForm) {
            corpLoginForm.addEventListener('submit', async (e) => {
                e.preventDefault();

                const email = document.getElementById('loginEmail').value.trim();
                const pass = document.getElementById('loginPassword').value.trim();

                if (!email || !pass) {
                    alert("Lütfen kurumsal e-posta ve şifrenizi giriniz.");
                    return;
                }

                const submitBtn = corpLoginForm.querySelector('.login-btn');
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Doğrulanıyor...';
                submitBtn.disabled = true;

                try {
                    const response = await fetch('/api/b2b/login', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ email, password: pass })
                    });
                    const result = await response.json();

                    if (result.success) {
                        if (result.token) sessionStorage.setItem('vestaToken', result.token);
                        submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Giriş Başarılı';
                        if (result.role === 'admin') {
                            setTimeout(() => { window.location.href = 'corporate.html'; }, 800);
                        } else {
                            sessionStorage.setItem('b2bAgencyName', result.officeName);
                            sessionStorage.setItem('b2bIsOwner', String(result.isOwner));
                            sessionStorage.setItem('b2bUserName', result.userName);
                            sessionStorage.setItem('b2bUserRole', result.userRole);
                            sessionStorage.setItem('b2bOfficeId', result.officeId || '');
                            setTimeout(() => { window.location.href = 'agency.html'; }, 800);
                        }
                    } else {
                        alert(result.error || "Hatalı kurumsal e-posta veya şifre!");
                        submitBtn.innerHTML = originalText;
                        submitBtn.disabled = false;
                    }
                } catch (err) {
                    console.error("Kurumsal giriş hatası:", err);
                    alert("Sunucuya bağlanılamadı. Lütfen tekrar deneyin.");
                    submitBtn.innerHTML = originalText;
                    submitBtn.disabled = false;
                }
            });
        }

        // Access Key login submit
        if (corpKeyLoginForm) {
            corpKeyLoginForm.addEventListener('submit', async (e) => {
                e.preventDefault();

                const key = document.getElementById('loginKey').value.trim();

                if (!key) {
                    alert("Lütfen B2B erişim kodunu giriniz.");
                    return;
                }

                const submitBtn = corpKeyLoginForm.querySelector('.login-btn');
                const originalText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Doğrulanıyor...';
                submitBtn.disabled = true;

                // --- Client-side offline B2B anahtar veritabanı ---
                const OFFLINE_B2B_KEYS = [
                    { key: 'VESTA-2026-B2B', role: 'admin' },
                    { key: 'VESTA-AGENCY-2026', role: 'agency', id: '1', officeName: 'Altın Ortak Acente', userName: 'Altın Ortak Acente Yetkilisi', userRole: 'Gold Partner', isOwner: true },
                    { key: 'VESTA-BODRUM-2026', role: 'agency', id: '2', officeName: 'Bodrum Lüks Emlak', userName: 'Bodrum Lüks Emlak Yetkilisi', userRole: 'Silver Partner', isOwner: true },
                    { key: 'VESTA-EGE-2026', role: 'agency', id: '3', officeName: 'Ege Gayrimenkul Yatırım', userName: 'Ege Gayrimenkul Yatırım Yetkilisi', userRole: 'Bronz Partner', isOwner: true },
                    { key: 'VESTA-ALTIN-CANER-8811', role: 'agency', id: '1', officeName: 'Altın Ortak Acente', userName: 'Caner Yılmaz', userRole: 'Lüks Konut Uzmanı', isOwner: false },
                    { key: 'VESTA-ALTIN-ELIF-5522', role: 'agency', id: '1', officeName: 'Altın Ortak Acente', userName: 'Elif Demir', userRole: 'Ticari Gayrimenkul Danışmanı', isOwner: false },
                    { key: 'VESTA-ALTIN-HAKAN-3344', role: 'agency', id: '1', officeName: 'Altın Ortak Acente', userName: 'Hakan Kaya', userRole: 'Arsa Yatırım Uzmanı', isOwner: false },
                    { key: 'VESTA-BODRUM-MURAT-4411', role: 'agency', id: '2', officeName: 'Bodrum Lüks Emlak', userName: 'Murat Koç', userRole: 'Bodrum Bölge Danışmanı', isOwner: false },
                    { key: 'VESTA-BODRUM-ZEYNEP-2233', role: 'agency', id: '2', officeName: 'Bodrum Lüks Emlak', userName: 'Zeynep Arslan', userRole: 'Lüks Portföy Yöneticisi', isOwner: false },
                    { key: 'VESTA-BODRUM-BURAK-6677', role: 'agency', id: '2', officeName: 'Bodrum Lüks Emlak', userName: 'Burak Çelik', userRole: 'Gayrimenkul Yatırım Danışmanı', isOwner: false },
                    { key: 'VESTA-EGE-ASLI-1122', role: 'agency', id: '3', officeName: 'Ege Gayrimenkul Yatırım', userName: 'Aslı Tandoğan', userRole: 'Çeşme Bölge Sorumlusu', isOwner: false },
                    { key: 'VESTA-EGE-GOKHAN-9988', role: 'agency', id: '3', officeName: 'Ege Gayrimenkul Yatırım', userName: 'Gökhan Avcı', userRole: 'Yatırım Finansman Danışmanı', isOwner: false },
                    { key: 'VESTA-EGE-MERVE-7766', role: 'agency', id: '3', officeName: 'Ege Gayrimenkul Yatırım', userName: 'Merve Bulut', userRole: 'Konut ve Ticari Satış Danışmanı', isOwner: false }
                ];

                const offlineB2bLogin = (keyVal) => {
                    const matched = OFFLINE_B2B_KEYS.find(k => k.key.toUpperCase() === keyVal.toUpperCase().trim());
                    if (!matched) return null;
                    return { success: true, role: matched.role, officeName: matched.officeName, userName: matched.userName, userRole: matched.userRole, isOwner: matched.isOwner, officeId: matched.id };
                };

                try {
                    let result;
                    try {
                        const response = await fetch('/api/b2b/login-key', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ key })
                        });
                        result = await response.json();
                    } catch (fetchErr) {
                        // Backend çevrimdışı - client-side doğrulama kullan
                        console.warn('Backend çevrimdışı, client-side B2B key doğrulaması kullanılıyor.');
                        result = offlineB2bLogin(key) || { success: false, error: 'Hatalı B2B Erişim Kodu!' };
                    }

                    if (result.success) {
                        if (result.token) sessionStorage.setItem('vestaToken', result.token);
                        submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Kod Doğrulandı';

                        if (result.role === 'admin') {
                            setTimeout(() => {
                                window.location.href = 'corporate.html';
                            }, 800);
                        } else if (result.role === 'agency') {
                            sessionStorage.setItem('b2bAgencyName', result.officeName);
                            sessionStorage.setItem('b2bIsOwner', result.isOwner.toString());
                            sessionStorage.setItem('b2bUserName', result.userName);
                            sessionStorage.setItem('b2bUserRole', result.userRole);
                            sessionStorage.setItem('b2bOfficeId', result.officeId || '');
                            setTimeout(() => {
                                window.location.href = 'agency.html';
                            }, 800);
                        }
                    } else {
                        alert(result.error || "Hatalı B2B Erişim Kodu!");
                        submitBtn.innerHTML = originalText;
                        submitBtn.disabled = false;
                    }
                } catch (err) {
                    console.error("B2B giriş hatası:", err);
                    alert("Giriş yapılırken bir hata oluştu.");
                    submitBtn.innerHTML = originalText;
                    submitBtn.disabled = false;
                }
            });
        }
    }

    // ==========================================
    // 14. B2C INVESTOR AUTHENTICATION LOGIC
    // ==========================================
    const btnInvestorLogin = document.getElementById('btnInvestorLogin');
    const btnInvestorRegister = document.getElementById('btnInvestorRegister');
    const loginModal = document.getElementById('investorLoginModal');
    const registerModal = document.getElementById('investorRegisterModal');
    const closeLoginBtn = document.getElementById('closeInvestorLoginBtn');
    const closeRegisterBtn = document.getElementById('closeInvestorRegisterBtn');
    const switchToRegister = document.getElementById('switchToRegister');
    const switchToLogin = document.getElementById('switchToLogin');
    const investorLoginForm = document.getElementById('investorLoginForm');
    const investorRegisterForm = document.getElementById('investorRegisterForm');
    const btnInvestorLogout = document.getElementById('btnInvestorLogout');

    // Update Header Auth States
    const updateInvestorHeader = () => {
        const authGroup = document.getElementById('investorAuthGroup');
        const profileGroup = document.getElementById('investorProfileGroup');
        const profileName = document.getElementById('investorProfileName');
        const investorName = sessionStorage.getItem('investorName');

        const marketingContent = document.getElementById('marketingContent');
        const investorDashboard = document.getElementById('investorDashboard');

        const marketingNavLinks = document.getElementById('marketingNavLinks');
        const investorNavLinks = document.getElementById('investorNavLinks');
        const b2bDivider = document.getElementById('b2bDivider');
        const b2bLoginLink = document.getElementById('b2bLoginLink');

        const logoLink = document.querySelector('.site-header .logo');
        if (logoLink) {
            if (investorName) {
                logoLink.setAttribute('href', '#investorDashboard');
            } else {
                logoLink.setAttribute('href', 'index.html');
            }
        }

        if (investorName) {
            if (authGroup) authGroup.style.display = 'none';
            if (profileGroup) {
                profileGroup.style.display = 'flex';
                profileGroup.style.alignItems = 'center';
                profileGroup.style.gap = '10px';
            }
            if (profileName) {
                const spanEl = profileName.querySelector('span');
                if (spanEl) spanEl.textContent = investorName.toUpperCase();
            }

            // Show dashboard and hide marketing content
            if (marketingContent) marketingContent.style.display = 'none';
            if (investorDashboard) {
                investorDashboard.style.display = 'block';
                fetchAndRenderInvestorDashboard();
                loadInvestorSales();
                if (window.switchInvestorTab) {
                    window.switchInvestorTab('summary');
                }
            }

            // Dynamic header menu
            if (marketingNavLinks) marketingNavLinks.style.display = 'none';
            if (investorNavLinks) investorNavLinks.style.display = 'contents';

            // Hide B2B logins when logged in as B2C investor
            if (b2bDivider) b2bDivider.style.display = 'none';
            if (b2bLoginLink) b2bLoginLink.style.display = 'none';
        } else {
            if (authGroup) {
                authGroup.style.display = 'inline-flex';
                authGroup.style.alignItems = 'center';
                authGroup.style.gap = '8px';
            }
            if (profileGroup) profileGroup.style.display = 'none';

            // Show marketing content and hide dashboard
            if (marketingContent) marketingContent.style.display = 'block';
            if (investorDashboard) investorDashboard.style.display = 'none';

            // Dynamic header menu
            if (marketingNavLinks) marketingNavLinks.style.display = 'contents';
            if (investorNavLinks) investorNavLinks.style.display = 'none';

            // Show B2B logins when logged out
            if (b2bDivider) b2bDivider.style.display = 'inline';
            if (b2bLoginLink) b2bLoginLink.style.display = 'inline-flex';
        }
    };

    async function fetchAndRenderInvestorDashboard() {
        const investorEmail = sessionStorage.getItem('investorEmail');
        if (!investorEmail) return;

        const tableBody = document.getElementById('investorLeadsTableBody');
        if (!tableBody) return;

        try {
            // Fetch member profile details to get assigned office
            try {
                const profileRes = await fetch(`/api/members/profile?email=${encodeURIComponent(investorEmail)}`);
                const profileResult = await profileRes.json();
                if (profileResult.success && profileResult.member) {
                    const member = profileResult.member;
                    if (member.phone) sessionStorage.setItem('investorPhone', member.phone);
                    if (member.name) sessionStorage.setItem('investorName', member.name);
                    const assignedProfEl = document.getElementById('invAssignedProfessional');
                    const assignedProfSubEl = document.getElementById('invAssignedProfessionalSubDesc');
                    if (assignedProfEl) {
                        if (member.assignedOfficeName) {
                            assignedProfEl.textContent = member.assignedOfficeName;
                            if (assignedProfSubEl) assignedProfSubEl.textContent = "Atanan Emlak Ofisi";
                        } else {
                            assignedProfEl.textContent = "Ahmet Yılmaz";
                            if (assignedProfSubEl) assignedProfSubEl.textContent = "Vesta Başdanışmanı";
                        }
                    }
                }
            } catch (err) {
                console.error("Profil bilgisi alınamadı:", err);
            }

            const response = await fetch('/api/leads');
            const result = await response.json();

            if (result.success && result.leads) {
                // Filter leads that match this investor's email
                const myLeads = result.leads.filter(lead => 
                    lead.email && lead.email.toLowerCase() === investorEmail.toLowerCase()
                );

                // Update Metrics Summary
                const totalReqEl = document.getElementById('invTotalRequests');
                const totalValueEl = document.getElementById('invTotalValue');
                const regionEl = document.getElementById('invRegion');

                if (totalReqEl) totalReqEl.textContent = myLeads.length + " Adet";
                
                // Calculate estimated value sum
                let estimatedSum = 0;
                let lastRegion = '-';
                
                myLeads.forEach(lead => {
                    const details = lead.details || {};
                    // Get city
                    if (details.alimCity) {
                        lastRegion = details.alimCity + (details.alimDistrict ? ` (${details.alimDistrict})` : '');
                    } else if (details.satimCity) {
                        lastRegion = details.satimCity + (details.satimDistrict ? ` (${details.satimDistrict})` : '');
                    }

                    // Extract budget/price
                    const budgetStr = (details.alimBudget || details.satimPrice || '').toLowerCase().trim();
                    if (budgetStr) {
                        let parsedVal = 0;
                        if (budgetStr.includes('15m - 30m')) {
                            parsedVal = 22500000;
                        } else if (budgetStr.includes('5m - 15m')) {
                            parsedVal = 10000000;
                        } else if (budgetStr.includes('30m+')) {
                            parsedVal = 45000000;
                        } else if (budgetStr.includes('5m-10m')) {
                            parsedVal = 7500000;
                        } else if (budgetStr.includes('10m-25m')) {
                            parsedVal = 17500000;
                        } else if (budgetStr.includes('25m-50m')) {
                            parsedVal = 37500000;
                        } else if (budgetStr.includes('50m-100m')) {
                            parsedVal = 75000000;
                        } else if (budgetStr.includes('100m+')) {
                            parsedVal = 125000000;
                        } else {
                            // try to parse a direct number like "24.500.000 ₺"
                            const cleanNum = parseInt(budgetStr.replace(/[^0-9]/g, ''));
                            if (!isNaN(cleanNum)) {
                                if (cleanNum < 10000 && (budgetStr.includes('m') || budgetStr.includes('M'))) {
                                    parsedVal = cleanNum * 1000000;
                                } else {
                                    parsedVal = cleanNum;
                                }
                            }
                        }
                        estimatedSum += parsedVal;
                    }
                });

                if (totalValueEl) {
                    if (estimatedSum > 0) {
                        totalValueEl.textContent = (estimatedSum / 1000000).toFixed(1) + "M ₺";
                    } else {
                        totalValueEl.textContent = "Analiz Ediliyor";
                    }
                }
                if (regionEl) regionEl.textContent = lastRegion !== '-' ? lastRegion : 'Belirtilmedi';

                // Render Table Rows
                tableBody.innerHTML = '';
                
                // Welcome name on Summary Tab
                const welcomeNameEl = document.getElementById('summaryWelcomeName');
                if (welcomeNameEl) {
                    welcomeNameEl.textContent = sessionStorage.getItem('investorName') || '-';
                }

                const latestRequestBox = document.getElementById('summaryLatestRequestBox');
                const noRequestBox = document.getElementById('summaryNoRequestBox');

                if (myLeads.length === 0) {
                    tableBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:40px; color:var(--text-secondary);">Henüz bir yatırım başvurusunda bulunmadınız. Yukarıdaki "Yeni Yatırıma Başla" butonundan ilk talebinizi oluşturabilirsiniz.</td></tr>`;
                    const timelineBox = document.getElementById('invProcessTimelineBox');
                    if (timelineBox) timelineBox.style.display = 'none';
                    if (latestRequestBox) latestRequestBox.style.display = 'none';
                    if (noRequestBox) noRequestBox.style.display = 'block';
                    return;
                }

                if (latestRequestBox) latestRequestBox.style.display = 'block';
                if (noRequestBox) noRequestBox.style.display = 'none';

                // Get the most recent lead (last item in array)
                const latestLead = myLeads[myLeads.length - 1];
                const latestDetails = latestLead.details || {};
                const isLatestAlim = latestLead.subject.toLowerCase().includes('alim') || latestDetails.transactionType === 'alim';
                
                const reqTypeEl = document.getElementById('summaryLatestRequestType');
                const reqServiceEl = document.getElementById('summaryLatestRequestService');
                const reqBudgetEl = document.getElementById('summaryLatestRequestBudget');
                const reqStageEl = document.getElementById('summaryLatestRequestStage');

                if (reqTypeEl) reqTypeEl.textContent = isLatestAlim ? 'Satın Alma (Alıcı)' : 'Mülk Satışı (Satıcı)';
                
                const formatService = (val) => {
                    const types = { konut: 'Konut (Daire)', villa: 'Lüks Villa', arsa: 'Arsa/Arazi', ticari: 'Ticari Mülk', sanayi: 'Sanayi Tesisi', otel: 'Otel/Turistik Tesis' };
                    return types[val] || val;
                };
                const latestServiceText = latestDetails.alimService || latestDetails.satimType || 'Gayrimenkul Başvurusu';
                if (reqServiceEl) reqServiceEl.textContent = formatService(latestServiceText);
                
                if (reqBudgetEl) reqBudgetEl.textContent = latestDetails.alimBudget || latestDetails.satimPrice || '-';

                myLeads.forEach((lead, index) => {
                    const details = lead.details || {};
                    const tr = document.createElement('tr');
                    tr.style.borderBottom = '1px solid rgba(15, 118, 110, 0.08)';
                    
                    const isAlim = lead.subject.toLowerCase().includes('alim') || details.transactionType === 'alim';
                    const typeText = isAlim ? 'Satın Alma (Alıcı)' : 'Mülk Satışı (Satıcı)';
                    const typeBadgeColor = isAlim ? 'var(--primary-color)' : '#0F766E';
                    
                    const serviceText = details.alimService || details.satimType || 'Gayrimenkul Başvurusu';

                    const locationText = (details.alimCity ? `${details.alimCity} / ${details.alimDistrict}` : '') || 
                                         (details.satimCity ? `${details.satimCity} / ${details.satimDistrict}` : '') || '-';
                    
                    const budgetText = details.alimBudget || details.satimPrice || '-';

                    // Dynamic stage determination
                    let stageText = 'Ön Analiz';
                    if (index === 1) stageText = 'Fizibilite Raporu';
                    if (index === 2) stageText = 'Hukuki Kontrol';
                    if (index >= 3) stageText = 'Yatırım Tamamlandı';

                    tr.innerHTML = `
                        <td style="padding:16px 24px; font-size:0.85rem; color:#FFFFFF;">${lead.date}</td>
                        <td style="padding:16px 24px;"><span style="background-color:${typeBadgeColor}; color:#FFFFFF; font-size:0.7rem; padding:4px 8px; border-radius:4px; font-weight:500; text-transform:uppercase;">${typeText}</span></td>
                        <td style="padding:16px 24px; font-size:0.85rem; color:#FFFFFF; font-weight:500;">${formatService(serviceText)}</td>
                        <td style="padding:16px 24px; font-size:0.85rem; color:#FFFFFF;">${locationText}<br><span style="font-size:0.75rem; color:var(--primary-color);">${budgetText}</span></td>
                        <td style="padding:16px 24px;"><span style="color:#0F766E; font-weight:600; font-size:0.85rem;"><i class="fa-solid fa-spinner fa-spin" style="margin-right:6px; font-size:0.75rem;"></i> ${stageText}</span></td>
                    `;
                    tableBody.appendChild(tr);

                    // Update latest lead stage text in summary card if it is the latest
                    if (lead === latestLead) {
                        if (reqStageEl) reqStageEl.textContent = stageText;
                    }
                });

                // Display and highlight timeline for the most recent lead
                const timelineBox = document.getElementById('invProcessTimelineBox');
                if (timelineBox) {
                    timelineBox.style.display = 'block';
                    const step1 = document.getElementById('invStep1Icon');
                    const step2 = document.getElementById('invStep2Icon');
                    const step3 = document.getElementById('invStep3Icon');
                    const step4 = document.getElementById('invStep4Icon');
                    const step5 = document.getElementById('invStep5Icon');

                    if (step1 && step2 && step3 && step4 && step5) {
                        // Reset all to default (inactive)
                        const steps = [step1, step2, step3, step4, step5];
                        steps.forEach(step => {
                            step.style.backgroundColor = 'var(--border-color)';
                            step.style.color = 'var(--text-secondary)';
                            step.style.border = 'none';
                        });

                        const leadsCount = myLeads.length;
                        
                        if (leadsCount === 1) {
                            // Step 1: Active, Step 2: In-Progress
                            step1.style.backgroundColor = 'var(--primary-color)'; step1.style.color = '#FFFFFF';
                            step2.style.backgroundColor = 'rgba(15, 118, 110, 0.2)'; step2.style.color = '#0F766E'; step2.style.border = '2px dashed #0F766E';
                        } else if (leadsCount === 2) {
                            // Step 1 & 2: Active, Step 3: In-Progress
                            step1.style.backgroundColor = 'var(--primary-color)'; step1.style.color = '#FFFFFF';
                            step2.style.backgroundColor = 'var(--primary-color)'; step2.style.color = '#FFFFFF';
                            step3.style.backgroundColor = 'rgba(15, 118, 110, 0.2)'; step3.style.color = '#0F766E'; step3.style.border = '2px dashed #0F766E';
                        } else if (leadsCount === 3) {
                            // Step 1, 2 & 3: Active, Step 4: In-Progress
                            step1.style.backgroundColor = 'var(--primary-color)'; step1.style.color = '#FFFFFF';
                            step2.style.backgroundColor = 'var(--primary-color)'; step2.style.color = '#FFFFFF';
                            step3.style.backgroundColor = 'var(--primary-color)'; step3.style.color = '#FFFFFF';
                            step4.style.backgroundColor = 'rgba(15, 118, 110, 0.2)'; step4.style.color = '#0F766E'; step4.style.border = '2px dashed #0F766E';
                        } else {
                            // Step 1, 2, 3 & 4: Active, Step 5: In-Progress
                            step1.style.backgroundColor = 'var(--primary-color)'; step1.style.color = '#FFFFFF';
                            step2.style.backgroundColor = 'var(--primary-color)'; step2.style.color = '#FFFFFF';
                            step3.style.backgroundColor = 'var(--primary-color)'; step3.style.color = '#FFFFFF';
                            step4.style.backgroundColor = 'var(--primary-color)'; step4.style.color = '#FFFFFF';
                            step5.style.backgroundColor = 'rgba(15, 118, 110, 0.2)'; step5.style.color = '#0F766E'; step5.style.border = '2px dashed #0F766E';
                        }
                    }
                }
            }
        } catch (error) {
            console.error("Yatırımcı paneli verisi yüklenirken hata oluştu:", error);
        }
    }

    async function loadInvestorSales() {
        const gridContainer = document.getElementById('investorSalesGrid');
        const emptyEl = document.getElementById('investorSalesEmpty');
        const badgeEl = document.getElementById('investorSalesLoadingBadge');
        if (!gridContainer) return;

        const email = sessionStorage.getItem('investorEmail');
        if (!email) {
            if (emptyEl) emptyEl.style.display = 'block';
            if (badgeEl) badgeEl.textContent = '0 Başvuru';
            return;
        }

        try {
            if (badgeEl) badgeEl.textContent = 'Yükleniyor...';
            gridContainer.innerHTML = '';
            
            const response = await fetch('/api/leads');
            const result = await response.json();

            if (result.success && result.leads) {
                const mySales = result.leads.filter(lead => {
                    const details = lead.details || {};
                    const isEmailMatch = lead.email && lead.email.toLowerCase() === email.toLowerCase();
                    const isSatim = details.transactionType === 'satim' || (lead.subject && lead.subject.toLowerCase().includes('satim'));
                    return isEmailMatch && isSatim;
                });

                if (badgeEl) badgeEl.textContent = `${mySales.length} Başvuru`;

                if (mySales.length === 0) {
                    if (emptyEl) emptyEl.style.display = 'block';
                    gridContainer.style.display = 'none';
                    return;
                }

                if (emptyEl) emptyEl.style.display = 'none';
                gridContainer.style.display = 'grid';

                const typeMap = {
                    konut: 'Konut (Daire/Rezidans)',
                    villa: 'Lüks Villa / Müstakil Ev',
                    arsa: 'Arsa / Arazi',
                    ticari: 'Ticari Mülk (Ofis/Mağaza)',
                    sanayi: 'Sanayi Tesisi / Fabrika',
                    otel: 'Turistik Tesis / Otel'
                };
                const titleMap = {
                    kat_mulkiyeti: 'Kat Mülkiyeti',
                    kat_irtifaki: 'Kat İrtifakı',
                    mustakil: 'Müstakil Parsel',
                    hisseli: 'Hisseli Tapu'
                };

                mySales.forEach((sale, index) => {
                    const details = sale.details || {};
                    const card = document.createElement('div');
                    card.style.background = 'rgba(7, 37, 23, 0.2)';
                    card.style.border = '1px solid var(--border-color)';
                    card.style.borderRadius = '8px';
                    card.style.padding = '20px';
                    card.style.transition = 'all 0.3s ease';
                    card.style.display = 'flex';
                    card.style.flexDirection = 'column';
                    card.style.justifyContent = 'space-between';

                    // Hover effect dynamically
                    card.addEventListener('mouseenter', () => {
                        card.style.borderColor = 'var(--primary-color)';
                        card.style.boxShadow = '0 4px 15px rgba(39, 174, 96, 0.1)';
                    });
                    card.addEventListener('mouseleave', () => {
                        card.style.borderColor = 'var(--border-color)';
                        card.style.boxShadow = 'none';
                    });

                    const typeText = typeMap[details.satimType] || details.satimType || 'Belirtilmedi';
                    const titleText = titleMap[details.satimTitle] || details.satimTitle || 'Belirtilmedi';
                    const cityText = details.satimCity ? (details.satimCity.charAt(0).toUpperCase() + details.satimCity.slice(1)) : '';
                    const distText = details.satimDistrict ? (details.satimDistrict.charAt(0).toUpperCase() + details.satimDistrict.slice(1)) : '';
                    const locationText = cityText && distText ? `${cityText} / ${distText}` : (cityText || distText || 'Belirtilmedi');
                    const priceText = details.satimPrice || 'Belirtilmedi';

                    // Icon selection
                    let iconClass = 'fa-building';
                    if (details.satimType === 'villa') iconClass = 'fa-house-chimney';
                    else if (details.satimType === 'arsa') iconClass = 'fa-tree';
                    else if (details.satimType === 'ticari') iconClass = 'fa-shop';
                    else if (details.satimType === 'sanayi') iconClass = 'fa-industry';
                    else if (details.satimType === 'otel') iconClass = 'fa-hotel';

                    // Stage
                    let stageText = 'Ön Analiz';
                    let stageColor = '#0F766E';
                    if (index === 1) {
                        stageText = 'Fizibilite Raporu Hazırlanıyor';
                        stageColor = 'var(--primary-color)';
                    } else if (index >= 2) {
                        stageText = 'Aktif Pazarlamada';
                        stageColor = '#2ECC71';
                    }

                    card.innerHTML = `
                        <div>
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 15px; border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 10px;">
                                <span style="display: flex; align-items: center; gap: 8px; font-size: 0.85rem; font-weight: 600; color: #FFFFFF;">
                                    <i class="fa-solid ${iconClass}" style="color: var(--primary-color); font-size: 1rem;"></i>
                                    ${typeText}
                                </span>
                                <span style="font-size: 0.65rem; text-transform: uppercase; background: rgba(15, 118, 110, 0.15); color: #0F766E; padding: 2px 8px; border-radius: 4px; font-weight: 500;">
                                    ${sale.date.split(' ')[0]}
                                </span>
                            </div>

                            <div style="display: flex; flex-direction: column; gap: 8px; font-size: 0.78rem; color: var(--text-secondary); margin-bottom: 15px;">
                                <div style="display: flex; justify-content: space-between;">
                                    <span>Konum:</span>
                                    <strong style="color: #FFFFFF;">${locationText}</strong>
                                </div>
                                <div style="display: flex; justify-content: space-between;">
                                    <span>Tapu Durumu:</span>
                                    <strong style="color: #FFFFFF;">${titleText}</strong>
                                </div>
                                <div style="display: flex; justify-content: space-between;">
                                    <span>Ada / Parsel:</span>
                                    <strong style="color: #FFFFFF;">${details.satimAda || '-'} / ${details.satimParsel || '-'}</strong>
                                </div>
                                <div style="display: flex; justify-content: space-between;">
                                    <span>Yüzölçümü:</span>
                                    <strong style="color: #FFFFFF;">${details.satimArea ? `${details.satimArea} m²` : 'Belirtilmedi'}</strong>
                                </div>
                                <div style="display: flex; justify-content: space-between;">
                                    <span>Talep Edilen Fiyat:</span>
                                    <strong style="color: var(--primary-color); font-size: 0.82rem;">${priceText}</strong>
                                </div>
                            </div>
                        </div>
                        
                        <div style="border-top: 1px solid rgba(255,255,255,0.06); padding-top: 10px; display: flex; justify-content: space-between; align-items: center;">
                            <span style="font-size: 0.72rem; color: var(--text-secondary);">Durum:</span>
                            <span style="font-size: 0.72rem; font-weight: 600; color: ${stageColor};">
                                <i class="fa-solid fa-circle-dot" style="font-size: 0.55rem; margin-right: 4px;"></i>${stageText}
                            </span>
                        </div>
                    `;
                    gridContainer.appendChild(card);
                });
            }
        } catch (err) {
            console.error("Satış başvuruları yüklenemedi:", err);
            if (badgeEl) badgeEl.textContent = 'Hata';
        }
    }

    // Initialize Header State on Page Load
    updateInvestorHeader();

    // Toggle Modal Helper
    const toggleModalEl = (modalEl, show) => {
        if (!modalEl) return;
        if (show) {
            modalEl.classList.add('active');
            document.body.style.overflow = 'hidden';
        } else {
            modalEl.classList.remove('active');
            document.body.style.overflow = '';
        }
    };

    // Modal Event Listeners
    if (btnInvestorLogin) {
        btnInvestorLogin.addEventListener('click', (e) => {
            e.preventDefault();
            toggleModalEl(loginModal, true);
        });
    }

    if (btnInvestorRegister) {
        btnInvestorRegister.addEventListener('click', (e) => {
            e.preventDefault();
            toggleModalEl(registerModal, true);
        });
    }

    if (closeLoginBtn) {
        closeLoginBtn.addEventListener('click', () => {
            toggleModalEl(loginModal, false);
        });
    }

    if (closeRegisterBtn) {
        closeRegisterBtn.addEventListener('click', () => {
            toggleModalEl(registerModal, false);
        });
    }

    // Close on outside click
    if (loginModal) {
        loginModal.addEventListener('click', (e) => {
            if (e.target === loginModal) {
                toggleModalEl(loginModal, false);
            }
        });
    }
    if (registerModal) {
        registerModal.addEventListener('click', (e) => {
            if (e.target === registerModal) {
                toggleModalEl(registerModal, false);
            }
        });
    }

    // Switch between modals
    if (switchToRegister) {
        switchToRegister.addEventListener('click', (e) => {
            e.preventDefault();
            toggleModalEl(loginModal, false);
            toggleModalEl(registerModal, true);
        });
    }

    if (switchToLogin) {
        switchToLogin.addEventListener('click', (e) => {
            e.preventDefault();
            toggleModalEl(registerModal, false);
            toggleModalEl(loginModal, true);
        });
    }

    // Toggle between Investor Email/Password and Access Key forms
    const investorKeyLoginForm = document.getElementById('investorKeyLoginForm');
    const ilSwitchToKey = document.getElementById('ilSwitchToKey');
    const ilSwitchToEmail = document.getElementById('ilSwitchToEmail');

    if (ilSwitchToKey && ilSwitchToEmail && investorLoginForm && investorKeyLoginForm) {
        ilSwitchToKey.addEventListener('click', (e) => {
            e.preventDefault();
            investorLoginForm.style.display = 'none';
            investorKeyLoginForm.style.display = 'block';
        });

        ilSwitchToEmail.addEventListener('click', (e) => {
            e.preventDefault();
            investorKeyLoginForm.style.display = 'none';
            investorLoginForm.style.display = 'block';
        });
    }

    // Investor Login Submission (Email/Password)
    if (investorLoginForm) {
        investorLoginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('ilEmail').value.trim();
            const password = document.getElementById('ilPassword').value;

            if (!email || !password) {
                alert("Lütfen tüm alanları doldurunuz.");
                return;
            }

            const submitBtn = investorLoginForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.innerHTML;
            submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Giriş Yapılıyor...';
            submitBtn.disabled = true;

            // --- Client-side offline yatırımcı üye veritabanı ---
            const OFFLINE_MEMBERS = [
                { id: '1', name: 'Mehmet Can', email: 'investor@vestaglobal.com', password: 'investor2026', phone: '+90 555 444 3322' },
                { id: '2', name: 'Murat Yılmaz', email: 'murat.investor@gmail.com', password: 'investor2026', phone: '+90 532 999 8877' },
                { id: '3', name: 'Selin Demir', email: 'selin.investor@gmail.com', password: 'investor2026', phone: '+90 544 888 7766' }
            ];

            try {
                let result;
                try {
                    const response = await fetch('/api/members/login', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ email, password })
                    });
                    result = await response.json();
                } catch (fetchErr) {
                    // Backend çevrimdışı - client-side doğrulama kullan
                    console.warn('Backend çevrimdışı, client-side üye doğrulaması kullanılıyor.');
                    const found = OFFLINE_MEMBERS.find(m => m.email.toLowerCase() === email.toLowerCase() && m.password === password);
                    result = found
                        ? { success: true, member: { name: found.name, email: found.email, phone: found.phone } }
                        : { success: false, error: 'Hatalı e-posta veya şifre!' };
                }

                if (result.success && result.member) {
                    if (result.token) sessionStorage.setItem('vestaToken', result.token);
                    if (result.member.id) sessionStorage.setItem('investorMemberId', result.member.id);
                    sessionStorage.setItem('investorName', result.member.name);
                    sessionStorage.setItem('investorEmail', result.member.email);
                    sessionStorage.setItem('investorPhone', result.member.phone || '');
                    updateInvestorHeader();
                    toggleModalEl(loginModal, false);
                    investorLoginForm.reset();
                    alert(`Hoş geldiniz, ${result.member.name}!`);
                } else {
                    alert(result.error || "Giriş başarısız.");
                }
            } catch (err) {
                console.error("Giriş hatası:", err);
                alert("Giriş yapılırken bir hata oluştu.");
            } finally {
                submitBtn.innerHTML = originalText;
                submitBtn.disabled = false;
            }
        });
    }

    // Investor Access Key Login Submission
    if (investorKeyLoginForm) {
        investorKeyLoginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const key = document.getElementById('ilKey').value.trim();

            if (!key) {
                alert("Lütfen erişim kodunu giriniz.");
                return;
            }

            const submitBtn = investorKeyLoginForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.innerHTML;
            submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Doğrulanıyor...';
            submitBtn.disabled = true;

            // --- Client-side offline yatırımcı erişim kodu kontrolü ---
            const OFFLINE_INVESTOR_KEYS = [
                { key: 'VESTA-INVESTOR-2026', name: 'Mehmet Can', email: 'investor@vestaglobal.com', phone: '+90 555 444 3322' }
            ];

            try {
                let result;
                try {
                    const response = await fetch('/api/members/login-key', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ key })
                    });
                    result = await response.json();
                } catch (fetchErr) {
                    // Backend çevrimdışı - client-side doğrulama kullan
                    console.warn('Backend çevrimdışı, client-side investor key doğrulaması kullanılıyor.');
                    const found = OFFLINE_INVESTOR_KEYS.find(k => k.key.toUpperCase() === key.toUpperCase().trim());
                    result = found
                        ? { success: true, member: { name: found.name, email: found.email, phone: found.phone } }
                        : { success: false, error: 'Hatalı Yatırımcı Erişim Kodu!' };
                }

                if (result.success && result.member) {
                    sessionStorage.setItem('investorName', result.member.name);
                    sessionStorage.setItem('investorEmail', result.member.email);
                    sessionStorage.setItem('investorPhone', result.member.phone || '');
                    updateInvestorHeader();
                    toggleModalEl(loginModal, false);
                    investorKeyLoginForm.reset();
                    // Reset modal display state to default email form
                    investorKeyLoginForm.style.display = 'none';
                    investorLoginForm.style.display = 'block';
                    alert(`Hoş geldiniz, ${result.member.name}!`);
                } else {
                    alert(result.error || "Giriş başarısız.");
                }
            } catch (err) {
                console.error("Giriş hatası:", err);
                alert("Giriş yapılırken bir hata oluştu.");
            } finally {
                submitBtn.innerHTML = originalText;
                submitBtn.disabled = false;
            }
        });
    }

    // Investor Registration Submission
    if (investorRegisterForm) {
        investorRegisterForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = document.getElementById('irName').value.trim();
            const phone = document.getElementById('irPhone').value.trim();
            const email = document.getElementById('irEmail').value.trim();
            const password = document.getElementById('irPassword').value;

            if (!name || !phone || !email || !password) {
                alert("Lütfen tüm alanları doldurunuz.");
                return;
            }

            const submitBtn = investorRegisterForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.innerHTML;
            submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Kayıt Ediliyor...';
            submitBtn.disabled = true;

            try {
                const response = await fetch('/api/members/register', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ name, phone, email, password })
                });
                const result = await response.json();

                if (result.success) {
                    investorRegisterForm.reset();
                    toggleModalEl(registerModal, false);
                    alert("Kayıt işleminiz başarıyla tamamlanmıştır. Giriş yapabilirsiniz.");
                    toggleModalEl(loginModal, true);
                } else {
                    alert(result.error || "Kayıt başarısız.");
                }
            } catch (err) {
                console.error("Kayıt hatası:", err);
                alert("Kayıt olunurken sunucu hatası oluştu.");
            } finally {
                submitBtn.innerHTML = originalText;
                submitBtn.disabled = false;
            }
        });
    }

    // Investor Logout Handler
    if (btnInvestorLogout) {
        btnInvestorLogout.addEventListener('click', (e) => {
            e.preventDefault();
            sessionStorage.removeItem('vestaToken');
            sessionStorage.removeItem('investorMemberId');
            sessionStorage.removeItem('investorName');
            sessionStorage.removeItem('investorEmail');
            sessionStorage.removeItem('investorPhone');
            alert("Oturumunuz güvenli bir şekilde kapatılmıştır.");
            updateInvestorHeader();
            window.location.href = 'index.html';
        });
    }

    // B2B/B2C Global Logout Handler
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            sessionStorage.removeItem('vestaToken');
            sessionStorage.removeItem('investorMemberId');
            sessionStorage.removeItem('investorName');
            sessionStorage.removeItem('investorEmail');
            sessionStorage.removeItem('investorPhone');
            sessionStorage.removeItem('b2bAgencyName');
            sessionStorage.removeItem('b2bIsOwner');
            sessionStorage.removeItem('b2bUserName');
            sessionStorage.removeItem('b2bUserRole');
            sessionStorage.removeItem('b2bOfficeId');
        });
    }

    // ==========================================
    // 15. B2C INVESTOR DASHBOARD TAB SWITCHING
    // ==========================================
    const setupInvestorTabs = () => {
        const tabContents = document.querySelectorAll('.investor-tab-content');

        const switchTab = (tabId) => {
            // Hide all tab contents
            tabContents.forEach(content => {
                content.style.display = 'none';
            });

            // Show target tab content
            const targetContent = document.getElementById(`tab-${tabId}`);
            if (targetContent) {
                targetContent.style.display = 'block';
            }

            // Update active state on nav links
            const navLinks = document.querySelectorAll('#investorNavLinks .nav-link');
            navLinks.forEach(link => {
                if (link.getAttribute('data-tab') === tabId) {
                    link.classList.add('active');
                } else {
                    link.classList.remove('active');
                }
            });

            // Update dashboard section title/description depending on tab
            const dashboardTitle = document.querySelector('#investorDashboard .section-title');
            const dashboardDesc = document.querySelector('#investorDashboard .section-desc');
            if (dashboardTitle && dashboardDesc) {
                switch(tabId) {
                    case 'summary':
                        dashboardTitle.textContent = "Yatırımcı Portali";
                        dashboardDesc.textContent = "Genel bakış, yatırım özetleri ve hızlı işlemler.";
                        break;
                    case 'processes':
                        dashboardTitle.textContent = "Yatırım Süreçlerim";
                        dashboardDesc.textContent = "Başvurularınız, aktif yatırımlarınız ve güncel durum bilgileri.";
                        break;
                    case 'feasibility':
                        dashboardTitle.textContent = "Fizibilite Raporları";
                        dashboardDesc.textContent = "Yatırım projelerinize ait detaylı fizibilite ve kârlılık analizleri.";
                        break;
                    case 'legal':
                        dashboardTitle.textContent = "Hukuki Durum";
                        dashboardDesc.textContent = "Hukuk ekibimiz tarafından gerçekleştirilen tapu ve ruhsat incelemeleri (Due Diligence).";
                        break;
                    case 'contracts':
                        dashboardTitle.textContent = "Sözleşmelerim";
                        dashboardDesc.textContent = "Size atanmış resmi sözleşmeler, protokoller ve onaylı belgeler.";
                        loadInvestorContracts();
                        break;
                    case 'portfolios':
                        dashboardTitle.textContent = "Size Özel Portföy";
                        dashboardDesc.textContent = "Yatırım kriterlerinize göre eşleştirilen seçkin gayrimenkul önerileri.";
                        break;
                    case 'support':
                        dashboardTitle.textContent = "Uzman Desteği";
                        dashboardDesc.textContent = "Yatırım danışmanınızla canlı iletişim ve yapay zeka destek asistanı.";
                        break;
                    case 'sales':
                        dashboardTitle.textContent = "Satılacak Mülklerim";
                        dashboardDesc.textContent = "Satış başvurusunda bulunduğunuz mülkleriniz ve bildirdiğiniz detaylar.";
                        loadInvestorSales();
                        break;
                    case 'profile':
                        dashboardTitle.textContent = "Profil Bilgilerim";
                        dashboardDesc.textContent = "Gayrimenkul ve yatırım işlemlerinizde kullanılacak resmi ve kişisel profil verileriniz.";
                        loadInvestorProfile();
                        break;
                }
            }
        };

        // ---- Investor Contracts Tab Loader ----
        let _vestaInfo = null;
        async function getVestaInfo() {
            if (_vestaInfo) return _vestaInfo;
            try {
                const r = await fetch('/api/vesta-info');
                const d = await r.json();
                if (d.success) _vestaInfo = d.info;
            } catch (e) { /* ignore */ }
            return _vestaInfo || {};
        }

        async function loadInvestorContracts() {
            const cardsContainer = document.getElementById('investorContractCards');
            const emptyEl = document.getElementById('investorContractsEmpty');
            const badgeEl = document.getElementById('investorContractLoadingBadge');
            if (!cardsContainer) return;

            const email = sessionStorage.getItem('investorEmail');
            const memberId = sessionStorage.getItem('investorMemberId');

            if (!email && !memberId) {
                if (emptyEl) emptyEl.style.display = 'block';
                if (badgeEl) badgeEl.textContent = '0 Sözleşme';
                return;
            }

            try {
                if (badgeEl) badgeEl.textContent = 'Yükleniyor...';
                const query = memberId ? `memberId=${memberId}` : `email=${encodeURIComponent(email)}`;
                const [contractsRes, vestaInfo] = await Promise.all([
                    fetch(`/api/investor-contracts?${query}`),
                    getVestaInfo()
                ]);
                const data = await contractsRes.json();

                // memberId yoksa sessionStorage'a kaydet
                if (data.success && data.member && !memberId) {
                    sessionStorage.setItem('investorMemberId', data.member.id);
                }

                const list = (data.success && data.contracts) ? data.contracts : [];
                if (badgeEl) badgeEl.textContent = `${list.length} Sözleşme`;

                if (list.length === 0) {
                    cardsContainer.innerHTML = '';
                    if (emptyEl) emptyEl.style.display = 'block';
                    return;
                }

                if (emptyEl) emptyEl.style.display = 'none';
                cardsContainer.innerHTML = '';

                const currentMemberId = sessionStorage.getItem('investorMemberId') || data.member?.id;

                list.forEach(assignment => {
                    // assignment nesnesi hem contract hem de assignment alanlarını içeriyor
                    const contract = {
                        id: assignment.contractId || assignment.id,
                        title: assignment.title,
                        type: assignment.type,
                        content: assignment.content,
                        status: assignment.status,
                        date: assignment.date
                    };

                    const statusColorMap = {
                        'Yürürlükte': { color: '#2ECC71', icon: 'fa-circle-check' },
                        'Yönetici Onayı Bekleniyor': { color: '#0F766E', icon: 'fa-hourglass-half' },
                        'Yatırımcı İmzası Bekleniyor': { color: '#F1C40F', icon: 'fa-signature' },
                        'Ofis İmzası Bekleniyor': { color: '#3498DB', icon: 'fa-building' },
                        'İptal Edildi': { color: '#E74C3C', icon: 'fa-ban' }
                    };
                    const statusInfo = statusColorMap[assignment.status] || { color: '#F1C40F', icon: 'fa-clock' };

                    // Adım göstergesi
                    const steps = assignment.signatureFlow === 3
                        ? [
                            { label: 'Ofis İmzası', done: assignment.officeSigned },
                            { label: 'Yatırımcı İmzası', done: assignment.investorSigned },
                            { label: 'CEO Onayı', done: assignment.adminApproved }
                          ]
                        : [
                            { label: 'Yatırımcı İmzası', done: assignment.investorSigned },
                            { label: 'CEO Onayı', done: assignment.adminApproved }
                          ];

                    const stepsHTML = steps.map((s, i) => `
                        <div style="display:flex; align-items:center; gap:4px;">
                            <div style="width:20px; height:20px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:0.6rem; font-weight:700; flex-shrink:0;
                                background:${s.done ? '#2ECC71' : 'rgba(197,168,128,0.15)'}; color:${s.done ? '#fff' : 'var(--primary-color)'}; border:1.5px solid ${s.done ? '#2ECC71' : 'rgba(197,168,128,0.4)'};">
                                ${s.done ? '✓' : (i + 1)}
                            </div>
                            <span style="font-size:0.65rem; color:${s.done ? '#2ECC71' : 'var(--text-dark)'};">${s.label}</span>
                            ${i < steps.length - 1 ? '<span style="color:var(--border-color); margin:0 2px;">→</span>' : ''}
                        </div>`).join('');

                    const card = document.createElement('div');
                    card.style.cssText = 'background: var(--card-bg); border: 1px solid var(--border-color); border-radius: 10px; padding: 20px; transition: border-color 0.3s ease; display: flex; flex-direction: column; gap: 12px;';
                    card.onmouseenter = () => card.style.borderColor = 'var(--primary-color)';
                    card.onmouseleave = () => card.style.borderColor = 'var(--border-color)';

                    // İmzala butonu sadece "Yatırımcı İmzası Bekleniyor" durumunda
                    const canSign = assignment.status === 'Yatırımcı İmzası Bekleniyor';

                    card.innerHTML = `
                        <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                            <span style="background:rgba(197,168,128,0.15); color:var(--primary-color); font-size:0.68rem; font-weight:600; padding:3px 9px; border-radius:20px;">${assignment.type}</span>
                            <span style="font-size:0.7rem; font-weight:600; color:${statusInfo.color}; display:flex; align-items:center; gap:4px;">
                                <i class="fa-solid ${statusInfo.icon}" style="font-size:0.6rem;"></i>${assignment.status}
                            </span>
                        </div>
                        <h4 style="font-size:0.88rem; color:#fff; font-weight:700; margin:0; line-height:1.4;">${assignment.title}</h4>
                        <div style="font-size:0.7rem; color:var(--text-dark);">
                            Atayan: <strong style="color:var(--primary-color);">${assignment.assignedByOfficeName || assignment.assignedByName || 'Vesta Global'}</strong> · 
                            ${assignment.signatureFlow}-İmza Akışı · Atandı: ${assignment.assignDate}
                        </div>
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; padding:8px; background:rgba(7,37,23,0.2); border-radius:6px;">
                            ${stepsHTML}
                        </div>
                        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:4px;">
                            ${canSign ? `
                            <button class="btn btn-primary sign-investor-contract-btn"
                                data-contract-id="${contract.id}"
                                data-member-id="${currentMemberId}"
                                style="padding:8px 16px; font-size:0.78rem; flex:1; background: linear-gradient(135deg, #0F766E, #8B6A3E);">
                                <i class="fa-solid fa-signature" style="margin-right:6px;"></i>İmzala &amp; Onayla
                            </button>` : ''}
                            ${assignment.status === 'Yürürlükte' ? `
                            <button class="btn btn-success" disabled
                                style="padding:8px 16px; font-size:0.78rem; flex:1; background:#2ECC71; color:#fff; border:none; cursor:default; opacity:1;">
                                <i class="fa-solid fa-circle-check" style="margin-right:6px;"></i>Sözleşmeniz Onaylandı
                            </button>` : ''}
                            <button class="btn btn-secondary view-investor-contract-btn"
                                style="padding:7px 12px; font-size:0.75rem; flex:1;">
                                <i class="fa-solid fa-eye" style="margin-right:5px;"></i>Görüntüle
                            </button>
                            <button class="btn btn-secondary dl-pdf-btn"
                                style="padding:7px 10px; font-size:0.75rem;">
                                <i class="fa-solid fa-file-pdf" style="color:#E74C3C;"></i>
                            </button>
                            <button class="btn btn-secondary dl-word-btn"
                                style="padding:7px 10px; font-size:0.75rem;">
                                <i class="fa-solid fa-file-word" style="color:#3498DB;"></i>
                            </button>
                        </div>
                    `;

                    // Event: Görüntüle
                    card.querySelector('.view-investor-contract-btn').addEventListener('click', () => {
                        window.showContractDetailsModal(contract, assignment, vestaInfo);
                    });

                    // Event: PDF
                    card.querySelector('.dl-pdf-btn').addEventListener('click', () => {
                        window.downloadContractPDF(contract, assignment, vestaInfo);
                    });

                    // Event: Word
                    card.querySelector('.dl-word-btn').addEventListener('click', () => {
                        window.downloadContractWord(contract, assignment, vestaInfo);
                    });

                    // Event: İmzala
                    if (canSign) {
                        card.querySelector('.sign-investor-contract-btn').addEventListener('click', async (e) => {
                            const btn = e.currentTarget;
                            if (!confirm(`"${assignment.title}" sözleşmesini imzalayıp onaylıyor musunuz?\n\nİmzaladıktan sonra sözleşme yönetici onayına gönderilecektir.`)) return;
                            btn.disabled = true;
                            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> İmzalanıyor...';
                            try {
                                const r = await fetch(`/api/investor-contracts/${contract.id}/investor-sign`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ memberId: currentMemberId })
                                });
                                const rd = await r.json();
                                if (rd.success) {
                                    card.style.borderColor = '#2ECC71';
                                    btn.style.background = '#2ECC71';
                                    btn.innerHTML = '<i class="fa-solid fa-check"></i> İmzalandı!';
                                    setTimeout(() => loadInvestorContracts(), 1800);
                                } else {
                                    alert(rd.error || 'İmzalama başarısız.');
                                    btn.disabled = false;
                                    btn.innerHTML = '<i class="fa-solid fa-signature"></i> İmzala & Onayla';
                                }
                            } catch (err) {
                                alert('Bağlantı hatası.');
                                btn.disabled = false;
                                btn.innerHTML = '<i class="fa-solid fa-signature"></i> İmzala & Onayla';
                            }
                        });
                    }

                    cardsContainer.appendChild(card);
                });

            } catch (err) {
                console.error('Yatırımcı sözleşmeleri yüklenirken hata:', err);
                if (badgeEl) badgeEl.textContent = 'Hata';
                cardsContainer.innerHTML = '<p style="color:#E74C3C; font-size:0.82rem;">Sözleşmeler yüklenemedi.</p>';
            }
        }

        // Attach event listeners to nav links and shortcuts
        document.addEventListener('click', (e) => {
            const link = e.target.closest('#investorNavLinks .nav-link, .dashboard-shortcut-btn');
            if (link) {
                e.preventDefault();
                const tabId = link.getAttribute('data-tab') || link.getAttribute('data-target');
                if (tabId) {
                    switchTab(tabId);
                    // Scroll to top of dashboard smoothly
                    const dashboardEl = document.getElementById('investorDashboard');
                    if (dashboardEl) {
                        dashboardEl.scrollIntoView({ behavior: 'smooth' });
                    }
                }
            }
        });

        // Intercept logo click when logged in
        const logoLink = document.querySelector('.site-header .logo');
        if (logoLink) {
            logoLink.addEventListener('click', (e) => {
                const investorName = sessionStorage.getItem('investorName');
                if (investorName) {
                    e.preventDefault();
                    switchTab('summary');
                    const dashboardEl = document.getElementById('investorDashboard');
                    if (dashboardEl) {
                        dashboardEl.scrollIntoView({ behavior: 'smooth' });
                    }
                }
            });
        }

        // ---- Investor Profile Loader & Saver ----
        async function loadInvestorProfile() {
            const email = sessionStorage.getItem('investorEmail');
            if (!email) return;
            try {
                const res = await fetch(`/api/members/profile?email=${encodeURIComponent(email)}`);
                const data = await res.json();
                if (data.success && data.member) {
                    const m = data.member;
                    document.getElementById('profName').value = m.name || '';
                    document.getElementById('profEmail').value = m.email || '';
                    document.getElementById('profPhone').value = m.phone || '';
                    
                    const p = m.profile || {};
                    document.getElementById('profIdentity').value = p.identityNumber || '';
                    document.getElementById('profBirthDate').value = p.birthDate || '';
                    document.getElementById('profAddress').value = p.address || '';
                    document.getElementById('profBudget').value = p.budget || '';
                    document.getElementById('profPurpose').value = p.purpose || '';
                    document.getElementById('profRegions').value = p.regions || '';
                    document.getElementById('profTitleType').value = p.titleType || 'individual';
                    document.getElementById('profPoa').value = p.powerOfAttorney || 'no';
                    document.getElementById('profBankName').value = p.bankName || '';
                    document.getElementById('profBankIban').value = p.bankIban || '';
                    document.getElementById('profTaxOffice').value = p.companyTaxOffice || '';
                    document.getElementById('profTaxNumber').value = p.companyTaxNumber || '';

                    // Trigger change on titleType to show/hide corporate fields
                    const titleTypeSelect = document.getElementById('profTitleType');
                    if (titleTypeSelect) {
                        titleTypeSelect.dispatchEvent(new Event('change'));
                    }

                    // Check property types checkboxes
                    const checkedTypes = p.propertyTypes || [];
                    const checkboxes = document.querySelectorAll('input[name="profPropType"]');
                    checkboxes.forEach(cb => {
                        cb.checked = checkedTypes.includes(cb.value);
                    });
                }
            } catch (err) {
                console.error('Profil yüklenirken hata:', err);
            }
        }

        // Profile Form Setup
        const profileForm = document.getElementById('investorProfileForm');
        if (profileForm) {
            // Title type change listener
            const titleTypeSelect = document.getElementById('profTitleType');
            const corporateFields = document.getElementById('profCorporateFields');
            if (titleTypeSelect && corporateFields) {
                titleTypeSelect.addEventListener('change', () => {
                    if (titleTypeSelect.value === 'corporate') {
                        corporateFields.style.display = 'grid';
                    } else {
                        corporateFields.style.display = 'none';
                    }
                });
            }

            profileForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const email = sessionStorage.getItem('investorEmail');
                if (!email) return;

                const name = document.getElementById('profName').value;
                const phone = document.getElementById('profPhone').value;
                const identityNumber = document.getElementById('profIdentity').value;
                const birthDate = document.getElementById('profBirthDate').value;
                const address = document.getElementById('profAddress').value;
                const budget = document.getElementById('profBudget').value;
                const purpose = document.getElementById('profPurpose').value;
                const regions = document.getElementById('profRegions').value;
                const titleType = document.getElementById('profTitleType').value;
                const powerOfAttorney = document.getElementById('profPoa').value;
                const bankName = document.getElementById('profBankName').value;
                const bankIban = document.getElementById('profBankIban').value;
                const companyTaxOffice = document.getElementById('profTaxOffice').value;
                const companyTaxNumber = document.getElementById('profTaxNumber').value;

                // Property types checkboxes
                const propertyTypes = [];
                const checkboxes = document.querySelectorAll('input[name="profPropType"]:checked');
                checkboxes.forEach(cb => {
                    propertyTypes.push(cb.value);
                });

                const saveBtn = document.getElementById('saveProfileBtn');
                const origText = saveBtn.innerHTML;
                saveBtn.disabled = true;
                saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Kaydediliyor...';

                try {
                    const res = await fetch('/api/members/profile/update', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            email,
                            profileData: {
                                name,
                                phone,
                                identityNumber,
                                birthDate,
                                address,
                                budget,
                                purpose,
                                regions,
                                titleType,
                                powerOfAttorney,
                                bankName,
                                bankIban,
                                companyTaxOffice,
                                companyTaxNumber,
                                propertyTypes
                            }
                        })
                    });
                    const data = await res.json();
                    if (data.success) {
                        alert('Profil bilgileriniz başarıyla güncellendi!');
                        // Update sessionStorage name/phone in case they changed
                        if (data.member) {
                            if (data.member.name) {
                                sessionStorage.setItem('investorName', data.member.name);
                                const nameDisplay = document.getElementById('investorUserNameDisplay');
                                if (nameDisplay) nameDisplay.textContent = data.member.name;
                            }
                            if (data.member.phone) {
                                sessionStorage.setItem('investorPhone', data.member.phone);
                            }
                        }
                    } else {
                        alert(data.error || 'Profil güncellenirken bir hata oluştu.');
                    }
                } catch (err) {
                    console.error('Profil güncelleme hatası:', err);
                    alert('Bir ağ hatası oluştu.');
                } finally {
                    saveBtn.disabled = false;
                    saveBtn.innerHTML = origText;
                }
            });
        }

        // Expose switchTab globally
        window.switchInvestorTab = switchTab;
    };

    // Initialize tabs
    setupInvestorTabs();

    // Initialize Header State on Page Load after tab setup
    updateInvestorHeader();

    // ==========================================
    // YATIRIMCIya SÖZLEŞME ATAMA MODAL MANTIĞI
    // ==========================================
    (function initInvestorContractModal() {
        const modal = document.getElementById('investorContractAssignModal');
        if (!modal) return;

        let currentMemberId = null;
        let currentOfficeId = null;
        let allContracts = [];

        function parsePropertyText(text) {
            const result = {};
            if (!text) return result;
            const lines = text.split('\n');
            lines.forEach(line => {
                const parts = line.split(':');
                if (parts.length >= 2) {
                    const key = parts[0].trim();
                    const value = parts.slice(1).join(':').trim();
                    result[key] = value;
                }
            });
            return result;
        }

        function renderPropertyFields(contractId, propertyVal = '') {
            const container = document.getElementById('paramPropertyFieldsContainer');
            if (!container) return;

            const clean = (val) => {
                if (!val) return '';
                if (val.includes('....')) return '';
                return val;
            };

            const parsed = parsePropertyText(propertyVal);

            let html = '';
            if (contractId === 'CON-TR-201') {
                html = `
                    <div style="grid-column: span 2; display: block; margin-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 15px;">
                        <h6 style="font-size:0.75rem; text-transform:uppercase; color:var(--primary-color); margin:0 0 10px 0;">Gayrimenkul Detayları</h6>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px;">
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">İl / İlçe</label>
                                <input type="text" id="propSatilIlce" value="${clean(parsed['İl/İlçe'])}" placeholder="Örn: İstanbul / Beşiktaş" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Mahalle / Köy</label>
                                <input type="text" id="propSatMahalle" value="${clean(parsed['Mahalle/Köy'])}" placeholder="Örn: Levent" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Ada / Parsel</label>
                                <input type="text" id="propSatAdaParsel" value="${clean(parsed['Ada/Parsel'])}" placeholder="Örn: 123 / 45" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Bağımsız Bölüm No</label>
                                <input type="text" id="propSatBagimsiz" value="${clean(parsed['Bağımsız Bölüm No'])}" placeholder="Örn: 12" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Kat / Blok</label>
                                <input type="text" id="propSatKatBlok" value="${clean(parsed['Kat/Blok'])}" placeholder="Örn: 3 / A" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Yüzölçümü (m²)</label>
                                <input type="text" id="propSatAlan" value="${clean(parsed['Yüzölçümü'])}" placeholder="Örn: 120 m²" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Tapu Niteliği</label>
                                <input type="text" id="propSatNitelik" value="${clean(parsed['Tapu Niteliği (Mesken/Ofis/Arsa)'] || parsed['Tapu Niteliği'])}" placeholder="Örn: Mesken" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                        </div>
                    </div>`;
            } else if (contractId === 'CON-TR-202') {
                html = `
                    <div style="grid-column: span 2; display: block; margin-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 15px;">
                        <h6 style="font-size:0.75rem; text-transform:uppercase; color:var(--primary-color); margin:0 0 10px 0;">Gayrimenkul Detayları</h6>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px;">
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">İl / İlçe</label>
                                <input type="text" id="propYetIlIlce" value="${clean(parsed['İl/İlçe'])}" placeholder="Örn: İstanbul / Beşiktaş" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Mahalle / Köy</label>
                                <input type="text" id="propYetMahalle" value="${clean(parsed['Mahalle/Köy'])}" placeholder="Örn: Levent" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Ada / Parsel</label>
                                <input type="text" id="propYetAdaParsel" value="${clean(parsed['Ada/Parsel'])}" placeholder="Örn: 123 / 45" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Kullanım Alanı</label>
                                <input type="text" id="propYetAlan" value="${clean(parsed['Net/Brüt Kullanım Alanı'] || parsed['Kullanım Alanı'])}" placeholder="Örn: 120 m²" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Hedeflenen Bedel</label>
                                <input type="text" id="propYetBedel" value="${clean(parsed['Hedeflenen Satış / Kiralama Bedeli'] || parsed['Hedeflenen Bedel'])}" placeholder="Örn: 25.000.000 TL" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                        </div>
                    </div>`;
            } else if (contractId === 'CON-TR-203') {
                const match1 = propertyVal.match(/1\.\s*Taşınmaz Adresi\/Tapu:\s*(.*?)\s*Gösterim Tarihi:\s*(.*)/) || [];
                const match2 = propertyVal.match(/2\.\s*Taşınmaz Adresi\/Tapu:\s*(.*?)\s*Gösterim Tarihi:\s*(.*)/) || [];
                const match3 = propertyVal.match(/3\.\s*Taşınmaz Adresi\/Tapu:\s*(.*?)\s*Gösterim Tarihi:\s*(.*)/) || [];

                html = `
                    <div style="grid-column: span 2; display: block; margin-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 15px;">
                        <h6 style="font-size:0.75rem; text-transform:uppercase; color:var(--primary-color); margin:0 0 10px 0;">Yer Gösterilen Taşınmazlar</h6>
                        <div style="display: grid; grid-template-columns: 1fr; gap: 10px;">
                            <div style="display: flex; gap: 10px;">
                                <div style="flex: 2;">
                                    <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">1. Taşınmaz Adresi / Tapu Bilgisi</label>
                                    <input type="text" id="propYgM1" value="${clean(match1[1])}" placeholder="Örn: Barbaros Bulvarı No:45 Beşiktaş/İstanbul" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                                </div>
                                <div style="flex: 1;">
                                    <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Gösterim Tarihi</label>
                                    <input type="text" id="propYgD1" value="${clean(match1[2])}" placeholder="Örn: 24.06.2026" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                                </div>
                            </div>
                            <div style="display: flex; gap: 10px;">
                                <div style="flex: 2;">
                                    <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">2. Taşınmaz Adresi / Tapu Bilgisi</label>
                                    <input type="text" id="propYgM2" value="${clean(match2[1])}" placeholder="Örn: Nispetiye Cad. No:12 Beşiktaş/İstanbul" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                                </div>
                                <div style="flex: 1;">
                                    <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Gösterim Tarihi</label>
                                    <input type="text" id="propYgD2" value="${clean(match2[2])}" placeholder="Örn: 24.06.2026" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                                </div>
                            </div>
                            <div style="display: flex; gap: 10px;">
                                <div style="flex: 2;">
                                    <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">3. Taşınmaz Adresi / Tapu Bilgisi</label>
                                    <input type="text" id="propYgM3" value="${clean(match3[1])}" placeholder="Örn: Levent Büyükdere Cad. No:185 Beşiktaş/İstanbul" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                                </div>
                                <div style="flex: 1;">
                                    <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Gösterim Tarihi</label>
                                    <input type="text" id="propYgD3" value="${clean(match3[2])}" placeholder="Örn: 24.06.2026" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                                </div>
                            </div>
                        </div>
                    </div>`;
            } else if (contractId === 'CON-TR-204') {
                html = `
                    <div style="grid-column: span 2; display: block; margin-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 15px;">
                        <h6 style="font-size:0.75rem; text-transform:uppercase; color:var(--primary-color); margin:0 0 10px 0;">Kiralanan Taşınmaz Bilgileri</h6>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px;">
                            <div style="grid-column: span 2;">
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Taşınmazın Adresi</label>
                                <input type="text" id="propKiraAdres" value="${clean(parsed['Taşınmazın Adresi'])}" placeholder="Örn: Nispetiye Cad. No:12 D:4 Etiler, Beşiktaş / İstanbul" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Nitelik / Cinsi</label>
                                <input type="text" id="propKiraCinsi" value="${clean(parsed['Nitelik / Cinsi (Konut/Ofis/Dükkan)'] || parsed['Nitelik / Cinsi'])}" placeholder="Örn: Konut" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Tapu Detayları (Ada/Parsel/Daire No)</label>
                                <input type="text" id="propKiraAdaParselDaire" value="${clean(parsed['Tapu Detayları (Ada/Parsel/Daire No)'] || parsed['Tapu Detayları'])}" placeholder="Örn: 123 / 45 / Daire 4" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                        </div>
                    </div>`;
            } else if (contractId === 'CON-TR-205') {
                const match = propertyVal.match(/Franchisee'nin yetkilendirildiği özel faaliyet alanı (.*?) sınırlarıdır\./) || [];
                html = `
                    <div style="grid-column: span 2; display: block; margin-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 15px;">
                        <h6 style="font-size:0.75rem; text-transform:uppercase; color:var(--primary-color); margin:0 0 10px 0;">Acentelik Bölge Detayları</h6>
                        <div>
                            <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Özel Yetkili Faaliyet Bölgesi</label>
                            <input type="text" id="propFranAlan" value="${clean(match[1] || parsed['Franchisee\'nin yetkilendirildiği özel faaliyet alanı'])}" placeholder="Örn: Kadıköy / İstanbul" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                        </div>
                    </div>`;
            } else if (contractId === 'CON-TR-206') {
                html = `
                    <div style="grid-column: span 2; display: block; margin-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 15px;">
                        <h6 style="font-size:0.75rem; text-transform:uppercase; color:var(--primary-color); margin:0 0 10px 0;">İnşaat Yapılacak Taşınmaz Tapu Detayları</h6>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px;">
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">İl / İlçe</label>
                                <input type="text" id="propKatIlIlce" value="${clean(parsed['İl/İlçe'])}" placeholder="Örn: Ankara / Çankaya" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Mahalle / Köy</label>
                                <input type="text" id="propKatMahalle" value="${clean(parsed['Mahalle/Köy'])}" placeholder="Örn: Ümitköy" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Ada / Parsel</label>
                                <input type="text" id="propKatAdaParsel" value="${clean(parsed['Ada/Parsel'])}" placeholder="Örn: 987 / 12" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Mevcut Alan</label>
                                <input type="text" id="propKatAlan" value="${clean(parsed['Mevcut Alan'])}" placeholder="Örn: 1500 m²" style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">İmar Durumu</label>
                                <input type="text" id="propKatImar" value="${clean(parsed['İmar Durumu'])}" placeholder="Örn: Konut / Ticari imarlı inşaat arazisi." style="width:100%; padding:6px 8px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.75rem;">
                            </div>
                        </div>
                    </div>`;
            } else {
                html = `
                    <div style="grid-column: span 2; display: block; margin-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 15px;">
                        <h6 style="font-size:0.75rem; text-transform:uppercase; color:var(--primary-color); margin:0 0 10px 0;">Gayrimenkul / Bölge Detayları</h6>
                        <div>
                            <label style="display:block; font-size:0.68rem; margin-bottom:4px; color:var(--text-secondary);">Açıklama veya Detaylar</label>
                            <textarea id="propGenericDesc" placeholder="Gayrimenkul bilgileri veya bölge sınırları..." style="width:100%; padding:8px 10px; border-radius:4px; border:1px solid var(--border-color); background:var(--card-bg); color:#fff; font-size:0.78rem; height:70px; resize:vertical; box-sizing:border-box; font-family:inherit;">${propertyVal}</textarea>
                        </div>
                    </div>`;
            }

            container.innerHTML = html;
        }

        const closeModal = () => {
            modal.classList.remove('active');
            document.body.style.overflow = '';
            currentMemberId = null;
            currentOfficeId = null;
        };

        document.getElementById('closeInvestorContractAssignModalBtn')?.addEventListener('click', closeModal);
        document.getElementById('closeInvestorContractAssignModalFooterBtn')?.addEventListener('click', closeModal);
        modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

        // Expose globally so that agency row button click can trigger it
        window.openInvestorContractAssignModal = async (memberId, memberName, officeId) => {
            currentMemberId = memberId;
            currentOfficeId = officeId;

            const subtitleEl = document.getElementById('investorContractAssignSubtitle');
            if (subtitleEl) {
                subtitleEl.textContent = `${memberName} adlı yatırımcıya atanan ve atanabilecek sözleşmeler.`;
            }

            modal.classList.add('active');
            document.body.style.overflow = 'hidden';

            await loadAssignedContracts(memberId);
            await loadContractDropdown();
        };

        // Also keep standard admin document event delegation for corporate page
        document.addEventListener('click', async (e) => {
            const btn = e.target.closest('.open-investor-contract-modal-btn');
            if (!btn) return;

            const memberId = btn.getAttribute('data-member-id');
            const memberName = btn.getAttribute('data-member-name');
            const officeId = btn.getAttribute('data-office-id') || null;

            window.openInvestorContractAssignModal(memberId, memberName, officeId);
        });

        async function loadAssignedContracts(memberId) {
            const listEl = document.getElementById('investorAssignedContractsList');
            listEl.innerHTML = '<p style="color:var(--text-secondary); font-size:0.82rem;">Yükleniyor...</p>';

            try {
                const res = await fetch(`/api/investor-contracts?memberId=${memberId}`);
                const data = await res.json();

                if (!data.success || !data.contracts || data.contracts.length === 0) {
                    listEl.innerHTML = '<p style="color:var(--text-secondary); font-size:0.82rem; font-style:italic;">Henüz atanmış sözleşme yok.</p>';
                    return;
                }

                listEl.innerHTML = '';
                data.contracts.forEach(c => {
                    const item = document.createElement('div');
                    item.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:10px 14px; border:1px solid var(--border-color); border-radius:6px; margin-bottom:8px; background:rgba(7,37,23,0.15);';
                    item.innerHTML = `
                        <div>
                            <strong style="font-size:0.82rem; color:#fff; display:block;">${c.title}</strong>
                            <span style="font-size:0.72rem; color:var(--primary-color);">${c.type}</span>
                            <span style="font-size:0.7rem; color:var(--text-dark); margin-left:10px;">Atandı: ${c.assignDate}</span>
                        </div>
                        <button class="btn btn-secondary btn-sm remove-investor-contract-btn"
                            data-contract-id="${c.id}"
                            style="padding:4px 10px; font-size:0.7rem; color:#E74C3C; border-color:rgba(231,76,60,0.3);">
                            <i class="fa-solid fa-xmark"></i> Kaldır
                        </button>
                    `;
                    listEl.appendChild(item);
                });

                // Remove buttons
                listEl.querySelectorAll('.remove-investor-contract-btn').forEach(removeBtn => {
                    removeBtn.addEventListener('click', async () => {
                        const contractId = removeBtn.getAttribute('data-contract-id');
                        removeBtn.disabled = true;
                        removeBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
                        try {
                            const r = await fetch('/api/investor-contracts/unassign', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ memberId: currentMemberId, contractId })
                            });
                            const rd = await r.json();
                            if (rd.success) {
                                await loadAssignedContracts(currentMemberId);
                            } else {
                                alert(rd.error || 'Kaldırma işlemi başarısız.');
                                removeBtn.disabled = false;
                                removeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i> Kaldır';
                            }
                        } catch (err) {
                            alert('Bağlantı hatası.');
                            removeBtn.disabled = false;
                            removeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i> Kaldır';
                        }
                    });
                });

            } catch (err) {
                listEl.innerHTML = '<p style="color:#E74C3C; font-size:0.82rem;">Yüklenirken hata oluştu.</p>';
            }
        }

        async function loadContractDropdown() {
            const sel = document.getElementById('investorContractSelectDropdown');
            if (!sel) return;
            try {
                const storedAgencyName = sessionStorage.getItem('b2bAgencyName');
                const url = storedAgencyName 
                    ? `/api/contracts?officeName=${encodeURIComponent(storedAgencyName)}` 
                    : '/api/contracts';
                const res = await fetch(url);
                const data = await res.json();
                allContracts = (data.success && data.contracts) ? data.contracts : [];
                sel.innerHTML = '<option value="">-- Sözleşme seçiniz --</option>';
                allContracts.forEach(c => {
                    const opt = document.createElement('option');
                    opt.value = c.id;
                    opt.textContent = `${c.title} (${c.type})`;
                    sel.appendChild(opt);
                });

                // Attach change listener to pre-fill parameters dynamically
                if (!sel.dataset.changeBound) {
                    sel.dataset.changeBound = 'true';
                    sel.addEventListener('change', () => {
                        const contractId = sel.value;
                        const container = document.getElementById('investorContractParamsContainer');
                        if (!container) return;

                        if (!contractId) {
                            container.style.display = 'none';
                            const fieldsContainer = document.getElementById('paramPropertyFieldsContainer');
                            if (fieldsContainer) fieldsContainer.innerHTML = '';
                            return;
                        }

                        const contract = allContracts.find(c => c.id === contractId);
                        if (contract && contract.parameters) {
                            container.style.display = 'block';
                            document.getElementById('paramParties').value = contract.parameters.parties || '';
                            document.getElementById('paramPrice').value = contract.parameters.price || '';
                            document.getElementById('paramDuration').value = contract.parameters.duration || '';
                            document.getElementById('paramPenalty').value = contract.parameters.penalty || '';
                            renderPropertyFields(contractId, contract.parameters.property || '');
                        } else {
                            container.style.display = 'block';
                            document.getElementById('paramParties').value = '';
                            document.getElementById('paramPrice').value = '';
                            document.getElementById('paramDuration').value = '';
                            document.getElementById('paramPenalty').value = '';
                            renderPropertyFields(contractId, '');
                        }
                    });
                }
            } catch (err) {
                console.error('Sözleşmeler yüklenemedi:', err);
            }
        }

        // Assign button
        document.getElementById('doInvestorContractAssignBtn')?.addEventListener('click', async () => {
            const sel = document.getElementById('investorContractSelectDropdown');
            const note = document.getElementById('investorContractAssignNote');
            const contractId = sel?.value;
            if (!contractId) {
                alert('Lütfen bir sözleşme seçiniz.');
                return;
            }

            const assignBtn = document.getElementById('doInvestorContractAssignBtn');
            assignBtn.disabled = true;
            assignBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Atandı...';

            // Determine who is assigning from sessionStorage
            const storedAgencyName = sessionStorage.getItem('b2bAgencyName');
            const storedUserName = sessionStorage.getItem('b2bUserName');
            const storedOfficeId = sessionStorage.getItem('b2bOfficeId');
            const isOwner = sessionStorage.getItem('b2bIsOwner') !== 'false';

            let assignedBy = "admin";
            let assignedByName = "Vesta Global Admin";
            let officeId = currentOfficeId || storedOfficeId || null;

            if (storedAgencyName) {
                assignedBy = isOwner ? "office" : "advisor";
                assignedByName = storedUserName || storedAgencyName;
            }

            // Gather custom parameters
            const parties = document.getElementById('paramParties')?.value || '';
            const price = formatPriceCurrency(document.getElementById('paramPrice')?.value || '');
            const duration = document.getElementById('paramDuration')?.value || '';
            const penalty = document.getElementById('paramPenalty')?.value || '';
            
            let property = '';
            if (contractId === 'CON-TR-201') {
                const ilIlce = document.getElementById('propSatilIlce')?.value || '.................... / ....................';
                const mahalle = document.getElementById('propSatMahalle')?.value || '....................';
                const adaParsel = document.getElementById('propSatAdaParsel')?.value || '.................... / ....................';
                const bagimsiz = document.getElementById('propSatBagimsiz')?.value || '....................';
                const katBlok = document.getElementById('propSatKatBlok')?.value || '.................... / ....................';
                const alan = document.getElementById('propSatAlan')?.value || '.................... m²';
                const nitelik = document.getElementById('propSatNitelik')?.value || '....................';
                property = `İl/İlçe: ${ilIlce}\nMahalle/Köy: ${mahalle}\nAda/Parsel: ${adaParsel}\nBağımsız Bölüm No: ${bagimsiz}\nKat/Blok: ${katBlok}\nYüzölçümü: ${alan}\nTapu Niteliği (Mesken/Ofis/Arsa): ${nitelik}`;
            } else if (contractId === 'CON-TR-202') {
                const ilIlce = document.getElementById('propYetIlIlce')?.value || '.................... / ....................';
                const mahalle = document.getElementById('propYetMahalle')?.value || '....................';
                const adaParsel = document.getElementById('propYetAdaParsel')?.value || '.................... / ....................';
                const alan = document.getElementById('propYetAlan')?.value || '.................... m²';
                const bedelInput = document.getElementById('propYetBedel')?.value;
                const bedel = bedelInput ? formatPriceCurrency(bedelInput) : '.................... TL';
                property = `İl/İlçe: ${ilIlce}\nMahalle/Köy: ${mahalle}\nAda/Parsel: ${adaParsel}\nNet/Brüt Kullanım Alanı: ${alan}\nHedeflenen Satış / Kiralama Bedeli: ${bedel}`;
            } else if (contractId === 'CON-TR-203') {
                const m1 = document.getElementById('propYgM1')?.value || '................................................................';
                const d1 = document.getElementById('propYgD1')?.value || '....................';
                const m2 = document.getElementById('propYgM2')?.value || '................................................................';
                const d2 = document.getElementById('propYgD2')?.value || '....................';
                const m3 = document.getElementById('propYgM3')?.value || '................................................................';
                const d3 = document.getElementById('propYgD3')?.value || '....................';
                property = `1. Taşınmaz Adresi/Tapu: ${m1} Gösterim Tarihi: ${d1}\n2. Taşınmaz Adresi/Tapu: ${m2} Gösterim Tarihi: ${d2}\n3. Taşınmaz Adresi/Tapu: ${m3} Gösterim Tarihi: ${d3}`;
            } else if (contractId === 'CON-TR-204') {
                const adres = document.getElementById('propKiraAdres')?.value || '........................................................................................';
                const cinsi = document.getElementById('propKiraCinsi')?.value || '....................';
                const adaParselDaire = document.getElementById('propKiraAdaParselDaire')?.value || '.................... / .................... / ....................';
                property = `Taşınmazın Adresi: ${adres}\nNitelik / Cinsi (Konut/Ofis/Dükkan): ${cinsi}\nTapu Detayları (Ada/Parsel/Daire No): ${adaParselDaire}`;
            } else if (contractId === 'CON-TR-205') {
                const alan = document.getElementById('propFranAlan')?.value || '....................';
                property = `Franchisee'nin yetkilendirildiği özel faaliyet alanı ${alan} sınırlarıdır.`;
            } else if (contractId === 'CON-TR-206') {
                const ilIlce = document.getElementById('propKatIlIlce')?.value || '.................... / ....................';
                const mahalle = document.getElementById('propKatMahalle')?.value || '....................';
                const adaParsel = document.getElementById('propKatAdaParsel')?.value || '.................... / ....................';
                const alan = document.getElementById('propKatAlan')?.value || '.................... m²';
                const imar = document.getElementById('propKatImar')?.value || 'Konut / Ticari imarlı inşaat arazisi.';
                property = `İl/İlçe: ${ilIlce}\nMahalle/Köy: ${mahalle}\nAda/Parsel: ${adaParsel}\nMevcut Alan: ${alan}\nİmar Durumu: ${imar}`;
            } else {
                property = document.getElementById('propGenericDesc')?.value || '';
            }

            try {
                const res = await fetch('/api/investor-contracts/assign', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        memberId: currentMemberId, 
                        contractId, 
                        note: note?.value || '',
                        assignedBy,
                        assignedByName,
                        officeId,
                        parameters: { parties, price, duration, penalty, property }
                    })
                });
                const data = await res.json();
                if (data.success) {
                    if (note) note.value = '';
                    if (sel) sel.value = '';
                    
                    // Reset parameters fields
                    const partiesInput = document.getElementById('paramParties');
                    const priceInput = document.getElementById('paramPrice');
                    const durationInput = document.getElementById('paramDuration');
                    const penaltyInput = document.getElementById('paramPenalty');
                    const fieldsContainer = document.getElementById('paramPropertyFieldsContainer');
                    const container = document.getElementById('investorContractParamsContainer');
                    
                    if (partiesInput) partiesInput.value = '';
                    if (priceInput) priceInput.value = '';
                    if (durationInput) durationInput.value = '';
                    if (penaltyInput) penaltyInput.value = '';
                    if (fieldsContainer) fieldsContainer.innerHTML = '';
                    if (container) container.style.display = 'none';

                    await loadAssignedContracts(currentMemberId);
                } else {
                    alert(data.error || 'Atama başarısız.');
                }
            } finally {
                assignBtn.disabled = false;
                assignBtn.innerHTML = '<i class="fa-solid fa-check" style="margin-right: 6px;"></i>Ata';
            }
        });
    })();

    // Contract Sub-tab Filtering Listeners
    document.addEventListener('click', (e) => {
        const subTabBtn = e.target.closest('.contract-sub-tabs .sub-tab-btn');
        if (subTabBtn) {
            e.preventDefault();
            
            // Highlight clicked button
            const parent = subTabBtn.parentElement;
            parent.querySelectorAll('.sub-tab-btn').forEach(btn => {
                btn.className = 'btn btn-secondary sub-tab-btn';
                btn.style.background = 'transparent';
                btn.style.border = '1px solid var(--border-color)';
                btn.style.color = 'var(--text-secondary)';
            });
            subTabBtn.className = 'btn btn-primary sub-tab-btn';
            subTabBtn.style.background = '';
            subTabBtn.style.border = '';
            subTabBtn.style.color = '';

            // Update filter state
            b2bContractFilter = subTabBtn.getAttribute('data-filter');

            // Refresh view
            if (isCorporatePage) {
                fetchAndRenderContractsAdmin();
            } else if (isAgencyPage) {
                fetchAndRenderContractsAgency();
            }
        }
    });

    // Investor Contract (B2C) Sort Listeners
    document.addEventListener('click', (e) => {
        const sortBtn = e.target.closest('#sortInvestorContractsBtn, #sortInvestorContractsBtnAgency');
        if (sortBtn) {
            e.preventDefault();
            
            if (investorContractSortOrder === 'none' || investorContractSortOrder === 'desc') {
                investorContractSortOrder = 'asc';
            } else {
                investorContractSortOrder = 'desc';
            }
            
            // Refresh view instantly from cache
            if (isCorporatePage) {
                if (applyInvestorContractsFilterAndRender) applyInvestorContractsFilterAndRender();
                else fetchAndRenderPendingInvestorContracts();
            } else if (isAgencyPage) {
                if (applyInvestorContractsFilterAndRenderAgency) applyInvestorContractsFilterAndRenderAgency();
                else fetchAndRenderAssignedInvestorContractsAgency();
            }
        }
    });

    // Investor Contract (B2C) Filter Change Listeners
    document.addEventListener('change', (e) => {
        const selectFilter = e.target.closest('#statusFilterSelect, #statusFilterSelectAgency');
        if (selectFilter) {
            investorContractStatusFilter = selectFilter.value;
            
            // Sync values if both exist in DOM
            const otherSelect = document.getElementById(selectFilter.id === 'statusFilterSelect' ? 'statusFilterSelectAgency' : 'statusFilterSelect');
            if (otherSelect) {
                otherSelect.value = investorContractStatusFilter;
            }
            
            // Refresh view instantly from cache
            if (isCorporatePage) {
                if (applyInvestorContractsFilterAndRender) applyInvestorContractsFilterAndRender();
                else fetchAndRenderPendingInvestorContracts();
            } else if (isAgencyPage) {
                if (applyInvestorContractsFilterAndRenderAgency) applyInvestorContractsFilterAndRenderAgency();
                else fetchAndRenderAssignedInvestorContractsAgency();
            }
        }
    });

});

