document.addEventListener('DOMContentLoaded', () => {
    const isCorporatePage = document.body.classList.contains('dashboard-body');
    const isAgencyPage = document.body.classList.contains('agency-body');

    // ==========================================
    // 0. GLOBAL THEME MANAGER (DARK / LIGHT MODE)
    // ==========================================
    const updateThemeUI = (theme) => {
        const themeBtnIcons = document.querySelectorAll('#themeToggleBtn i');
        if (theme === 'light') {
            document.body.classList.add('light-mode');
            themeBtnIcons.forEach(icon => {
                icon.className = 'fa-solid fa-moon';
            });
            const btnSpan = document.querySelector('#themeToggleBtn span');
            if (btnSpan) btnSpan.textContent = 'Koyu Tema';
        } else {
            document.body.classList.remove('light-mode');
            themeBtnIcons.forEach(icon => {
                icon.className = 'fa-solid fa-sun';
            });
            const btnSpan = document.querySelector('#themeToggleBtn span');
            if (btnSpan) btnSpan.textContent = 'Açık Tema';
        }
    };

    // Load saved theme
    const savedTheme = localStorage.getItem('vesta-theme') || 'dark';
    updateThemeUI(savedTheme);

    // Bind event listeners to any theme toggle buttons on the page
    document.addEventListener('click', (e) => {
        const themeBtn = e.target.closest('#themeToggleBtn');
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
                data[key] = value;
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
    // 12. B2B CORPORATE DASHBOARD INTERACTION LOGIC
    // ==========================================

    if (isCorporatePage) {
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
                    } else if (tabName === 'members') {
                        dashboardPageTitle.textContent = 'Kayıtlı Yatırımcı Üyeler';
                        fetchAndRenderMembers();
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
            try {
                const response = await fetch('/api/leads');
                const result = await response.json();
                if (result.success && result.leads) {
                    renderLeads(result.leads);
                }
            } catch (error) {
                console.error("Gelen talepler yüklenirken hata oluştu:", error);
            }
        };

        function renderMembers(membersList) {
            const tableBody = document.getElementById('membersTableBody');
            if (!tableBody) return;
            tableBody.innerHTML = '';

            if (!membersList || membersList.length === 0) {
                tableBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:30px;">Henüz kayıtlı yatırımcı üye bulunmamaktadır.</td></tr>`;
                return;
            }

            membersList.forEach(member => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>#${member.id}</strong></td>
                    <td><strong>${member.name}</strong></td>
                    <td>${member.email}</td>
                    <td>${member.phone}</td>
                    <td><span style="font-size:0.8rem; color:var(--text-dark);">${member.lastActive || '-'}</span></td>
                `;
                tableBody.appendChild(tr);
            });
        }

        async function fetchAndRenderMembers() {
            try {
                const response = await fetch('/api/members');
                const result = await response.json();
                if (result.success && result.members) {
                    renderMembers(result.members);
                }
            } catch (error) {
                console.error("Kayıtlı üyeler yüklenirken hata oluştu:", error);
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

        // Sayfa yüklendiğinde ilk veri çekimini yap
        fetchAndRenderLeads();
    }

    // ==========================================
    // 12B. B2B AGENCY DASHBOARD INTERACTION LOGIC
    // ==========================================
    if (isAgencyPage) {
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
                    data[key] = value;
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

        // Email login submit
        if (corpLoginForm) {
            corpLoginForm.addEventListener('submit', (e) => {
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

                // Validate credentials
                setTimeout(() => {
                    if (email === 'admin@vestaglobal.com' && pass === 'vesta2026') {
                        submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Giriş Başarılı';
                        setTimeout(() => {
                            window.location.href = 'corporate.html';
                        }, 800);
                    } else if (email === 'agency@vestaglobal.com' && pass === 'agency2026') {
                        submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Giriş Başarılı';
                        setTimeout(() => {
                            window.location.href = 'agency.html';
                        }, 800);
                    } else {
                        alert("Hatalı kurumsal e-posta veya şifre!\n\nTest için:\nAdmin E-posta: admin@vestaglobal.com\nAdmin Şifre: vesta2026\n\nAcente E-posta: agency@vestaglobal.com\nAcente Şifre: agency2026");
                        submitBtn.innerHTML = originalText;
                        submitBtn.disabled = false;
                    }
                }, 1000);
            });
        }

        // Access Key login submit
        if (corpKeyLoginForm) {
            corpKeyLoginForm.addEventListener('submit', (e) => {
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

                // Validate B2B Code
                setTimeout(() => {
                    if (key === 'VESTA-2026-B2B') {
                        submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Kod Doğrulandı';
                        setTimeout(() => {
                            window.location.href = 'corporate.html';
                        }, 800);
                    } else if (key === 'VESTA-AGENCY-2026') {
                        submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Kod Doğrulandı';
                        setTimeout(() => {
                            window.location.href = 'agency.html';
                        }, 800);
                    } else {
                        alert("Hatalı B2B Erişim Kodu!\n\nTest için:\nAdmin Kodu: VESTA-2026-B2B\nAcente Kodu: VESTA-AGENCY-2026");
                        submitBtn.innerHTML = originalText;
                        submitBtn.disabled = false;
                    }
                }, 1000);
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
                    const budgetStr = details.alimBudget || details.satimPrice || '';
                    if (budgetStr.includes('15M - 30M')) {
                        estimatedSum += 22500000;
                    } else if (budgetStr.includes('5M - 15M')) {
                        estimatedSum += 10000000;
                    } else if (budgetStr.includes('30M+')) {
                        estimatedSum += 45000000;
                    } else {
                        // try to parse number
                        const cleanNum = parseInt(budgetStr.replace(/[^0-9]/g, ''));
                        if (!isNaN(cleanNum)) {
                            estimatedSum += cleanNum;
                        }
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
                    tr.style.borderBottom = '1px solid rgba(197, 168, 128, 0.08)';
                    
                    const isAlim = lead.subject.toLowerCase().includes('alim') || details.transactionType === 'alim';
                    const typeText = isAlim ? 'Satın Alma (Alıcı)' : 'Mülk Satışı (Satıcı)';
                    const typeBadgeColor = isAlim ? 'var(--primary-color)' : '#C5A880';
                    
                    const serviceText = details.alimService || details.satimType || 'Gayrimenkul Başvurusu';

                    const locationText = (details.alimCity ? `${details.alimCity} / ${details.alimDistrict}` : '') || 
                                         (details.satimCity ? `${details.satimCity} / ${details.satimDistrict}` : '') || '-';
                    
                    const budgetText = details.alimBudget || details.satimPrice || '-';

                    // Dynamic stage determination
                    let stageText = 'Ön Analiz';
                    if (index > 0) stageText = 'Fizibilite Raporu';
                    if (index > 1) stageText = 'Hukuki Kontrol';

                    tr.innerHTML = `
                        <td style="padding:16px 24px; font-size:0.85rem; color:#FFFFFF;">${lead.date}</td>
                        <td style="padding:16px 24px;"><span style="background-color:${typeBadgeColor}; color:#FFFFFF; font-size:0.7rem; padding:4px 8px; border-radius:4px; font-weight:500; text-transform:uppercase;">${typeText}</span></td>
                        <td style="padding:16px 24px; font-size:0.85rem; color:#FFFFFF; font-weight:500;">${formatService(serviceText)}</td>
                        <td style="padding:16px 24px; font-size:0.85rem; color:#FFFFFF;">${locationText}<br><span style="font-size:0.75rem; color:var(--primary-color);">${budgetText}</span></td>
                        <td style="padding:16px 24px;"><span style="color:#C5A880; font-weight:600; font-size:0.85rem;"><i class="fa-solid fa-spinner fa-spin" style="margin-right:6px; font-size:0.75rem;"></i> ${stageText}</span></td>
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
                        step1.style.backgroundColor = 'var(--primary-color)'; step1.style.color = '#FFFFFF';
                        step2.style.backgroundColor = 'var(--primary-color)'; step2.style.color = '#FFFFFF';
                        step3.style.backgroundColor = 'rgba(197, 168, 128, 0.2)';
                        step3.style.color = '#C5A880';
                        step3.style.border = '2px dashed #C5A880';
                        step4.style.backgroundColor = 'var(--border-color)'; step4.style.color = 'var(--text-secondary)';
                        step4.style.border = 'none';
                        step5.style.backgroundColor = 'var(--border-color)'; step5.style.color = 'var(--text-secondary)';
                        step5.style.border = 'none';
                    }
                }
            }
        } catch (error) {
            console.error("Yatırımcı paneli verisi yüklenirken hata oluştu:", error);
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

            try {
                const response = await fetch('/api/members/login', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ email, password })
                });
                const result = await response.json();

                if (result.success && result.member) {
                    sessionStorage.setItem('investorName', result.member.name);
                    sessionStorage.setItem('investorEmail', result.member.email);
                    updateInvestorHeader();
                    toggleModalEl(loginModal, false);
                    investorLoginForm.reset();
                    alert(`Hoş geldiniz, ${result.member.name}!`);
                } else {
                    alert(result.error || "Giriş başarısız.");
                }
            } catch (err) {
                console.error("Giriş hatası:", err);
                alert("Giriş yapılırken sunucu hatası oluştu.");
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

            try {
                const response = await fetch('/api/members/login-key', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ key })
                });
                const result = await response.json();

                if (result.success && result.member) {
                    sessionStorage.setItem('investorName', result.member.name);
                    sessionStorage.setItem('investorEmail', result.member.email);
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
                alert("Giriş yapılırken sunucu hatası oluştu.");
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
                    case 'portfolios':
                        dashboardTitle.textContent = "Size Özel Portföy";
                        dashboardDesc.textContent = "Yatırım kriterlerinize göre eşleştirilen seçkin gayrimenkul önerileri.";
                        break;
                    case 'support':
                        dashboardTitle.textContent = "Uzman Desteği";
                        dashboardDesc.textContent = "Yatırım danışmanınızla canlı iletişim ve yapay zeka destek asistanı.";
                        break;
                }
            }
        };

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

        // Expose switchTab globally
        window.switchInvestorTab = switchTab;
    };

    // Initialize tabs
    setupInvestorTabs();

    // Initialize Header State on Page Load after tab setup
    updateInvestorHeader();

});
