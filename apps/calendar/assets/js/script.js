/* =========================
   LOVE CALENDAR - MAIN SCRIPT
   ========================= */

// Initialize Supabase client with error handling
let supabaseClient;
// Supabase removed - returns empty stub
console.log('🔧 Supabase removed');
supabaseClient = null;
window.supabaseClient = null;

let currentUser = null;
let isAdminMode = false;
let selectedDateKey = "";
let currentPosts = [];
let editingIndex = null;
let compressImages = true; // Default: compress enabled
let lastFocusedField = null; // Track last focused input/textarea/editor
let isOfflineMode = false; // Track offline mode status
let currentVisibility = 'public'; // Track current post visibility ('public' or 'members')

// DOM Elements - will be initialized on load
let postBtn, addMomentBtn, cancelCreateBtn, postTitleInput, postLovedByInput, editor;
let adminDropdown, noteModal, modalDateTitle, postsContainer, createPanel;
let uploadProgressPanel, uploadProgressList, activeUploads;
let monthDisplay, calendarGrid, prevBtn, nextBtn, today;
let monthNames, weekdayNames, loginUsername, loginPassword, loginModal;

// Journey start date
const JOURNEY_START_DATE = "2025-10-19T08:00:00";

// Offline storage functions
const offlineStorage = {
  getPosts: (dateKey) => {
    const data = localStorage.getItem(`posts_${dateKey}`);
    return data ? JSON.parse(data) : [];
  },
  savePosts: (dateKey, posts) => {
    localStorage.setItem(`posts_${dateKey}`, JSON.stringify(posts));
  },
  getAllDates: () => {
    const dates = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith('posts_')) {
        dates.push(key.replace('posts_', ''));
      }
    }
    return dates;
  }
};

// Check network status
function checkNetworkStatus() {
  const isOnline = navigator.onLine;
  const offlineIndicator = document.getElementById('offlineIndicator');
  
  if (!isOnline && !isOfflineMode) {
    isOfflineMode = true;
    const offlineMsg = window.t ? window.t('msg.offline') : 'Offline mode: Changes will be saved locally';
    showToast(offlineMsg, 'warning');
    if (offlineIndicator) {
      offlineIndicator.classList.remove('hidden');
    }
  } else if (isOnline && isOfflineMode) {
    isOfflineMode = false;
    const onlineMsg = window.t ? window.t('msg.backOnline') : 'Back online! Syncing data...';
    showToast(onlineMsg, 'success');
    if (offlineIndicator) {
      offlineIndicator.classList.add('hidden');
    }
    // TODO: Implement sync with Supabase when back online
  }
}

// Listen for network changes
window.addEventListener('online', checkNetworkStatus);
window.addEventListener('offline', checkNetworkStatus);



let currentYear, currentMonth;

const COMPRESSION_SETTINGS = {

  targetSizeKB: 500,  // Target max file size 500KB
  maxWidth: 4096,     // High limit, essentially free dimension
  maxHeight: 4096,    // High limit, essentially free dimension
  initialQuality: 0.92,  // Start with higher quality
  minQuality: 0.75     // Don't go below this to avoid blur
};


// Compression always enabled (auto)
function generateRandomString(length) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// ============================================
// IMAGE COMPRESSION FUNCTION - TARGET 300KB
// ============================================

async function compressImage(file) {
  if (!compressImages) return file;
  
  // Skip if already under target size
  if (file.size < COMPRESSION_SETTINGS.targetSizeKB * 1024) {
    console.log(`Skipping compression: ${(file.size/1024).toFixed(1)}KB < ${COMPRESSION_SETTINGS.targetSizeKB}KB`);
    return file;
  }
  
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        
        // Only resize if image is very large (keep dimension free)
        if (width > COMPRESSION_SETTINGS.maxWidth || height > COMPRESSION_SETTINGS.maxHeight) {
          const ratio = Math.min(
            COMPRESSION_SETTINGS.maxWidth / width,
            COMPRESSION_SETTINGS.maxHeight / height
          );
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        
        // Find best quality to hit target size (prioritize quality)
        let minQuality = COMPRESSION_SETTINGS.minQuality;
        let maxQuality = COMPRESSION_SETTINGS.initialQuality;
        let bestBlob = null;
        let bestQuality = maxQuality;
        
        const tryCompress = (quality) => {
          return new Promise((res) => {
            canvas.toBlob((blob) => {
              res(blob);
            }, 'image/jpeg', quality);
          });
        };
        
        const findBestQuality = async () => {
          // Try with max quality first
          let blob = await tryCompress(maxQuality);
          
          // If already under target, use max quality
          if (blob.size <= COMPRESSION_SETTINGS.targetSizeKB * 1024) {
            bestBlob = blob;
            bestQuality = maxQuality;
          } else {
            // Binary search for best quality (smaller steps for better quality)
            let low = minQuality;
            let high = maxQuality;
            
            while (high - low > 0.02) {  // Small steps for precision
              const mid = (low + high) / 2;
              blob = await tryCompress(mid);
              
              if (blob.size <= COMPRESSION_SETTINGS.targetSizeKB * 1024) {
                bestQuality = mid;
                bestBlob = blob;
                low = mid;  // Try higher quality
              } else {
                high = mid;  // Need lower quality
              }
            }
            
            // If still too big at min quality, reduce dimensions slightly
            if (!bestBlob || bestBlob.size > COMPRESSION_SETTINGS.targetSizeKB * 1024) {
              const scale = Math.sqrt((COMPRESSION_SETTINGS.targetSizeKB * 1024) / blob.size) * 0.95;
              width = Math.round(width * scale);
              height = Math.round(height * scale);
              canvas.width = width;
              canvas.height = height;
              ctx.drawImage(img, 0, 0, width, height);
              blob = await tryCompress(minQuality);
              bestBlob = blob;
              bestQuality = minQuality;
            }
          }
          
          if (bestBlob) {
            const compressedFile = new File([bestBlob], file.name, {
              type: 'image/jpeg',
              lastModified: Date.now()
            });
            console.log(`Compressed: ${(file.size/1024).toFixed(1)}KB → ${(bestBlob.size/1024).toFixed(1)}KB (quality: ${bestQuality.toFixed(2)})`);
            resolve(compressedFile);
          } else {
            resolve(file);
          }
        };
        
        findBestQuality();
      };
      img.onerror = () => resolve(file);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

// ============================================
// AUTH & ADMIN FUNCTIONS
// ============================================

function getSavedUser() {
  try {
    const savedUser = localStorage.getItem("calendar_user");
    if (!savedUser) return null;
    
    const user = JSON.parse(savedUser);
    return user && user.username ? user : null;
  } catch (e) {
    console.error("Error parsing saved user:", e);
    localStorage.removeItem("calendar_user");
    return null;
  }
}

function updateUserUI(username) {
  const loginBtnText = document.getElementById("loginBtnText");
  const loginDropdownBtn = document.getElementById("loginDropdownBtn");
  const loginDropdown = document.getElementById("loginDropdown");
  const loginDropdownMenu = document.getElementById("loginDropdownMenu");
  
  if (username) {
    // User is logged in
    if (loginBtnText) {
      loginBtnText.textContent = username;
    }
    if (loginDropdownBtn) {
      loginDropdownBtn.classList.remove("hidden");
      loginDropdownBtn.setAttribute("title", `Logged in as ${username}`);
    }
    if (loginDropdown) {
      loginDropdown.classList.add("logged-in");
    }
  } else {
    // User is not logged in
    if (loginBtnText) {
      loginBtnText.textContent = "Login";
    }
    if (loginDropdownBtn) {
      loginDropdownBtn.classList.remove("hidden");
      loginDropdownBtn.setAttribute("title", "Login");
    }
    if (loginDropdown) {
      loginDropdown.classList.remove("logged-in");
    }
    if (loginDropdownMenu) {
      loginDropdownMenu.classList.add("hidden");
    }
  }
}

function restoreAuthSession() {
  currentUser = getSavedUser();
  updateUserUI(currentUser ? currentUser.username : null);
  
  if (currentUser) {
    enableAdminMode();
    return true;
  } else {
    enableViewMode();
    return false;
  }
}

async function initAuth() {
  return restoreAuthSession();
}

async function attemptLogin() {
  const username = loginUsername.value.trim();
  const password = loginPassword.value;

  if (!username || !password) {
    showToast("Please enter username and password", "error");
    return;
  }

  if (password.length < 6) {
    showToast("Password must be at least 6 characters", "error");
    return;
  }

  // Show loading state
  const submitBtn = document.getElementById("submitLogin");
  const originalText = submitBtn.textContent;
  submitBtn.textContent = "Logging in...";
  submitBtn.disabled = true;

  try {
    const user = await AUTH.login(username, password);

    currentUser = {
      username: user.username,
      id: user.id,
      role: user.role,
      loginTime: user.loginTime,
    };

    // Clear form
    loginUsername.value = "";
    loginPassword.value = "";

    // Update UI
    const loginBtnText = document.getElementById("loginBtnText");
    const loginDropdownBtn = document.getElementById("loginDropdownBtn");
    const loginDropdown = document.getElementById("loginDropdown");

    if (loginBtnText) {
      loginBtnText.textContent = currentUser.username;
    }
    if (loginDropdownBtn) {
      loginDropdownBtn.classList.remove("hidden");
    }
    if (loginDropdown) {
      loginDropdown.classList.add("logged-in");
    }

    // Close modal and enable admin mode
    loginModal.classList.add("hidden");
    enableAdminMode();

    showToast(`Welcome, ${user.username}!`, "success");
  } catch (err) {
    console.error('❌ Login error:', err);
    showToast(err.message || "Login failed. Please try again.", "error");
    loginPassword.value = "";
    loginPassword.focus();
  } finally {
    submitBtn.textContent = originalText;
    submitBtn.disabled = false;
  }
}

function logout() {
  // Call server logout (async, but fire-and-forget for UI responsiveness)
  AUTH.logout().catch(err => console.warn('Logout API call failed:', err));

  // Clear local state immediately
  currentUser = null;

  // Reset dropdown UI
  const loginBtnText = document.getElementById("loginBtnText");
  const loginDropdownBtn = document.getElementById("loginDropdownBtn");
  const loginDropdownMenu = document.getElementById("loginDropdownMenu");
  const loginDropdown = document.getElementById("loginDropdown");

  if (loginBtnText) {
    loginBtnText.textContent = "Login";
  }
  if (loginDropdownBtn) {
    loginDropdownBtn.classList.remove("active");
    loginDropdownBtn.classList.remove("hidden");
  }
  if (loginDropdownMenu) {
    loginDropdownMenu.classList.add("hidden");
  }
  if (loginDropdown) {
    loginDropdown.classList.remove("logged-in");
  }

  // Disable admin mode
  enableViewMode();

  const logoutMsg = window.t ? window.t('msg.logoutSuccess') : 'Logout berhasil!';
  showToast(logoutMsg, "success");
}

function enableAdminMode() {
  isAdminMode = true;
  
  // Show notifications for logged in user
  updateNotificationVisibility();
}

function enableViewMode() {
  isAdminMode = false;
  
  // Hide notifications for logged out user
  updateNotificationVisibility();
}

// ============================================
// ADMIN LOGIN FAB
// ============================================

async function initAdminLoginFab() {
  const loginModal = document.getElementById("loginModal");
  const loginDropdownBtn = document.getElementById("loginDropdownBtn");
  const loginDropdownMenu = document.getElementById("loginDropdownMenu");
  const loginBtnText = document.getElementById("loginBtnText");
  const loginDropdown = document.getElementById("loginDropdown");
  
  if (!loginModal) {
    console.error("Login modal not found");
    return;
  }
  
  // Always update UI based on current auth state
  if (currentUser && currentUser.username) {
    // User is logged in - ensure UI reflects this
    console.log("initAdminLoginFab: Updating UI for logged in user:", currentUser.username);
    if (loginBtnText) {
      loginBtnText.textContent = currentUser.username;
    }
    if (loginDropdownBtn) {
      loginDropdownBtn.classList.remove("hidden");
      loginDropdownBtn.setAttribute("title", `Logged in as ${currentUser.username}`);
    }
    if (loginDropdown) {
      loginDropdown.classList.add("logged-in");
    }
    enableAdminMode();
  } else {
    // User not logged in
    console.log("initAdminLoginFab: User not logged in");
    if (loginBtnText) {
      loginBtnText.textContent = "Login";
    }
    if (loginDropdownBtn) {
      loginDropdownBtn.classList.remove("hidden");
      loginDropdownBtn.setAttribute("title", "Login");
    }
    if (loginDropdown) {
      loginDropdown.classList.remove("logged-in");
    }
    if (loginDropdownMenu) {
      loginDropdownMenu.classList.add("hidden");
    }
    enableViewMode();
  }
  
  // Handle dropdown toggle
  if (loginDropdownBtn) {
    loginDropdownBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      
      // If not logged in, open login modal
      if (!currentUser) {
        loginModal.classList.remove("hidden");
        setTimeout(() => {
          const usernameField = document.getElementById("loginUsername");
          if (usernameField) {
            usernameField.focus();
          }
        }, 100);
        return;
      }
      
      // If logged in, toggle dropdown menu
      const isHidden = loginDropdownMenu.classList.contains("hidden");
      if (isHidden) {
        loginDropdownMenu.classList.remove("hidden");
        loginDropdownBtn.classList.add("active");
      } else {
        loginDropdownMenu.classList.add("hidden");
        loginDropdownBtn.classList.remove("active");
      }
    });
  }
  
  // Handle dropdown menu items
  const profileBtn = document.getElementById("profileBtn");
  const historyDropdownBtn = document.getElementById("historyDropdownBtn");
  const settingsDropdownBtn = document.getElementById("settingsDropdownBtn");
  const logoutDropdownBtn = document.getElementById("logoutDropdownBtn");
  
  if (profileBtn) {
    profileBtn.addEventListener("click", () => {
      const profileModal = document.getElementById("profileModal");
      if (profileModal) {
        profileModal.classList.remove("hidden");
        
        // Load profile data
        loadProfileData();
      }
      loginDropdownMenu.classList.add("hidden");
      loginDropdownBtn.classList.remove("active");
    });
  }
  
  // Profile modal event listeners
  const closeProfileModal = document.getElementById("closeProfileModal");
  const cancelProfileEdit = document.getElementById("cancelProfileEdit");
  const saveProfile = document.getElementById("saveProfile");
  
  if (closeProfileModal) {
    closeProfileModal.addEventListener("click", () => {
      document.getElementById("profileModal").classList.add("hidden");
    });
  }
  
  if (cancelProfileEdit) {
    cancelProfileEdit.addEventListener("click", () => {
      document.getElementById("profileModal").classList.add("hidden");
    });
  }
  
  if (saveProfile) {
    saveProfile.addEventListener("click", async () => {
      await saveProfileData();
    });
  }
  
  // Close profile modal when clicking outside
  const profileModal = document.getElementById("profileModal");
  if (profileModal) {
    profileModal.addEventListener("click", (e) => {
      if (e.target === profileModal) {
        profileModal.classList.add("hidden");
      }
    });
  }
  
  if (historyDropdownBtn) {
    historyDropdownBtn.addEventListener("click", async () => {
      const historyModal = document.getElementById("historyModal");
      if (historyModal) {
        historyModal.classList.remove("hidden");
        
        // Set default tab to activity
        window.currentHistoryTab = 'activity';
        window.currentHistoryFilter = 'all';
        
        // Update tab UI
        const activityTab = document.getElementById('activityTab');
        const trashTab = document.getElementById('trashTab');
        const activityPanel = document.getElementById('activityPanel');
        const trashPanel = document.getElementById('trashPanel');
        
        if (activityTab) activityTab.classList.add('active');
        if (trashTab) trashTab.classList.remove('active');
        if (activityPanel) activityPanel.classList.remove('hidden');
        if (trashPanel) trashPanel.classList.add('hidden');
        
        // Clean up expired trash first
        await cleanupExpiredTrash();
        
        // Load activity data
        const history = await loadHistory('all');
        renderHistoryList(history);
      }
      loginDropdownMenu.classList.add("hidden");
      loginDropdownBtn.classList.remove("active");
    });
  }
  
  // Close history modal
  const closeHistoryModal = document.getElementById("closeHistoryModal");
  if (closeHistoryModal) {
    closeHistoryModal.addEventListener("click", () => {
      const historyModal = document.getElementById("historyModal");
      if (historyModal) {
        historyModal.classList.add("hidden");
      }
    });
  }
  
  // Close history modal when clicking outside
  const historyModal = document.getElementById("historyModal");
  if (historyModal) {
    historyModal.addEventListener("click", (e) => {
      if (e.target === historyModal) {
        historyModal.classList.add("hidden");
      }
    });
  }
  
  if (settingsDropdownBtn) {
    settingsDropdownBtn.addEventListener("click", () => {
      const settingsModal = document.getElementById("settingsModal");
      if (settingsModal) {
        settingsModal.classList.remove("hidden");
      }
      loginDropdownMenu.classList.add("hidden");
      loginDropdownBtn.classList.remove("active");
    });
  }
  
  if (logoutDropdownBtn) {
    logoutDropdownBtn.addEventListener("click", () => {
      // Show confirmation dialog
      showConfirmModal(
        "Sign out?", 
        "Are you sure you want to sign out? All unsaved changes will be lost.", 
        async (confirmed) => {
          if (confirmed) {
            logout();
          }
        },
        "🚪 Sign Out"
      );
    });
  }
  
  // Close dropdown when clicking outside
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".nav-dropdown")) {
      loginDropdownMenu.classList.add("hidden");
      loginDropdownBtn.classList.remove("active");
    }
  });
  
  // Close modal buttons
  const closeLoginModal = document.getElementById("closeLoginModal");
  const cancelLogin = document.getElementById("cancelLogin");
  
  if (closeLoginModal) {
    closeLoginModal.addEventListener("click", () => {
      loginModal.classList.add("hidden");
      clearLoginForm();
    });
  }
  
  if (cancelLogin) {
    cancelLogin.addEventListener("click", () => {
      loginModal.classList.add("hidden");
      clearLoginForm();
    });
  }
  
  // Close modal on Escape key
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !loginModal.classList.contains("hidden")) {
      loginModal.classList.add("hidden");
      clearLoginForm();
    }
  });
  
  // Close modal on background click
  loginModal.addEventListener("click", (e) => {
    if (e.target === loginModal) {
      loginModal.classList.add("hidden");
      clearLoginForm();
    }
  });
  
  // Submit login
  const submitLogin = document.getElementById("submitLogin");
  if (submitLogin) {
    submitLogin.addEventListener("click", attemptLogin);
  }
  
  // Handle Enter key in form fields
  const loginUsername = document.getElementById("loginUsername");
  const loginPassword = document.getElementById("loginPassword");
  
  if (loginUsername) {
    loginUsername.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        loginPassword.focus();
      }
    });
  }
  
  if (loginPassword) {
    loginPassword.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        attemptLogin();
      }
    });
  }
  
  // Clear form function
  function clearLoginForm() {
    if (loginUsername) loginUsername.value = "";
    if (loginPassword) loginPassword.value = "";
    const submitBtn = document.getElementById("submitLogin");
    if (submitBtn) {
      submitBtn.textContent = "Login";
      submitBtn.disabled = false;
    }
  }
}
  
  // ============================================
  // PROFILE FUNCTIONS
  // ============================================

  async function loadProfileData() {
    try {
      // Load user profile from localStorage or Supabase
      const profileUsername = document.getElementById("profileUsername");
      const profileDisplayName = document.getElementById("profileDisplayName");
      const profileBio = document.getElementById("profileBio");
      const profileEmail = document.getElementById("profileEmail");
      
      // Set username (readonly)
      if (profileUsername && currentUser) {
        profileUsername.value = currentUser.username || '';
      }
      
      // Load saved profile data
      const savedProfile = localStorage.getItem(`profile_${currentUser.username}`);
      if (savedProfile) {
        const profile = JSON.parse(savedProfile);
        if (profileDisplayName) profileDisplayName.value = profile.displayName || '';
        if (profileBio) profileBio.value = profile.bio || '';
        if (profileEmail) profileEmail.value = profile.email || '';
      }
      
      // Load statistics
      await loadProfileStats();
      
    } catch (error) {
      console.error("Error loading profile:", error);
      showToast("Failed to load profile", "error");
    }
  }

  async function loadProfileStats() {
    try {
      // Calculate total moments
      const totalMomentsEl = document.getElementById("totalMoments");
      let totalMoments = 0;
      
      // Count from offline storage
      const allDates = offlineStorage.getAllDates();
      allDates.forEach(dateKey => {
        const posts = offlineStorage.getPosts(dateKey);
        if (posts) totalMoments += posts.length;
      });
      
      // Also count from Supabase
      const { data: moments, error } = { data: [], error: null }; // await supabaseClient
        .from(window.SUPABASE_CONFIG.TABLES.MOMENTS)
        .select("id");
      
      if (!error && moments) {
        totalMoments = Math.max(totalMoments, moments.length);
      }
      
      if (totalMomentsEl) {
        totalMomentsEl.textContent = totalMoments;
      }
      
      // Calculate days together
      const totalDaysEl = document.getElementById("totalDays");
      const startDate = new Date(JOURNEY_START_DATE);
      const now = new Date();
      const daysDiff = Math.floor((now - startDate) / (1000 * 60 * 60 * 24));
      
      if (totalDaysEl) {
        totalDaysEl.textContent = daysDiff > 0 ? daysDiff : 0;
      }
      
      // Calculate login streak (simplified version)
      const loginStreakEl = document.getElementById("loginStreak");
      const loginHistory = JSON.parse(localStorage.getItem(`loginHistory_${currentUser.username}`) || '[]');
      let streak = 0;
      
      if (loginHistory.length > 0) {
        const today = new Date().toDateString();
        const yesterday = new Date(Date.now() - 86400000).toDateString();
        
        if (loginHistory[0] === today) {
          streak = 1;
          for (let i = 1; i < loginHistory.length; i++) {
            const checkDate = new Date(Date.now() - (i * 86400000)).toDateString();
            if (loginHistory[i] === checkDate) {
              streak++;
            } else {
              break;
            }
          }
        } else if (loginHistory[0] === yesterday) {
          streak = 1;
        }
      }
      
      if (loginStreakEl) {
        loginStreakEl.textContent = streak;
      }
      
    } catch (error) {
      console.error("Error loading stats:", error);
    }
  }

  async function saveProfileData() {
    try {
      const profileDisplayName = document.getElementById("profileDisplayName");
      const profileBio = document.getElementById("profileBio");
      const profileEmail = document.getElementById("profileEmail");
      
      // Validate email if provided
      if (profileEmail.value && !isValidEmail(profileEmail.value)) {
        showToast("Invalid email", "error");
        profileEmail.focus();
        return;
      }
      
      // Save profile data to localStorage
      const profileData = {
        displayName: profileDisplayName.value,
        bio: profileBio.value,
        email: profileEmail.value,
        updatedAt: new Date().toISOString()
      };
      
      localStorage.setItem(`profile_${currentUser.username}`, JSON.stringify(profileData));
      
      // Update login history
      const loginHistory = JSON.parse(localStorage.getItem(`loginHistory_${currentUser.username}`) || '[]');
      const today = new Date().toDateString();
      
      if (loginHistory[0] !== today) {
        loginHistory.unshift(today);
        if (loginHistory.length > 365) {
          loginHistory.pop();
        }
        localStorage.setItem(`loginHistory_${currentUser.username}`, JSON.stringify(loginHistory));
      }
      
      showToast("Profile saved successfully!", "success");
      document.getElementById("profileModal").classList.add("hidden");
      
    } catch (error) {
      console.error("Error saving profile:", error);
      showToast("Failed to save profile", "error");
    }
  }

  function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  // ============================================
  // ADMIN DROPDOWN (REMOVED - USING LOGIN DROPDOWN)
  // ============================================

  async function initAdminDropdown() {
    // Admin dropdown has been removed and replaced with login dropdown
    // This function is kept for backward compatibility but does nothing
    console.log("Admin dropdown removed - using login dropdown instead");
  }

  // ============================================
  // CALENDAR FUNCTIONS
  // ============================================

  function getStorageKey(year, month, day) {
    return `${year}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
  }

  function isSameDate(date1, date2) {
    return date1.getFullYear() === date2.getFullYear() &&
           date1.getMonth() === date2.getMonth() &&
           date1.getDate() === date2.getDate();
  }

async function renderCalendar(year, month) {
  monthDisplay.textContent = `${monthNames[month]} ${year}`;
  
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();
  
  // Calculate total cells needed (always 42 = 6 weeks × 7 days)
  const totalCells = 42;
  const emptyCellsBefore = firstDay;
  const daysToShow = Math.max(totalCells - emptyCellsBefore, daysInMonth);
  const totalDaysNeeded = emptyCellsBefore + daysInMonth;
  const emptyCellsAfter = totalCells - totalDaysNeeded;
  
  // Pre-fetch all special days for the month to avoid individual queries
  const allSpecialDays = await getSpecialDays(year);
  
  // Clear calendar grid right before building new content
  calendarGrid.innerHTML = "";
  
  // Add previous month dates (grayed out)
  const prevMonthStart = daysInPrevMonth - emptyCellsBefore + 1;
  for (let i = 0; i < emptyCellsBefore; i++) {
    const card = document.createElement("div");
    card.className = "day-card other-month";
    const prevDate = new Date(year, month - 1, prevMonthStart + i);
    card.dataset.day = String(prevMonthStart + i).padStart(2, "0");
    card.dataset.dateKey = getStorageKey(prevDate.getFullYear(), prevDate.getMonth() + 1, prevMonthStart + i);
    
    if (prevDate.getDay() === 0 || prevDate.getDay() === 6) card.classList.add("weekend");
    
    card.innerHTML = `<div class="day-number">${prevMonthStart + i}</div><div class="day-name">${weekdayNames[prevDate.getDay()]}</div>`;
    
    calendarGrid.appendChild(card);
  }
  
  // Add days of the month
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    const card = document.createElement("div");
    card.className = "day-card";
    card.dataset.day = String(d).padStart(2, "0");
    card.dataset.dateKey = getStorageKey(year, month + 1, d);
    
    if (date.getDay() === 0 || date.getDay() === 6) card.classList.add("weekend");
    if (isSameDate(date, today)) {
      card.classList.add("today");
      // Add entrance animation for today
      card.style.opacity = '0';
      card.style.transform = 'scale(0.8)';
    }
    
    // Check if this date has special days from pre-fetched data
    const specialDays = allSpecialDays.filter(sd => {
      const sdDate = new Date(sd.date + 'T12:00:00');
      return sdDate.getFullYear() === year && 
             sdDate.getMonth() === month && 
             sdDate.getDate() === d;
    });
    
    if (specialDays.length > 0) {
      card.classList.add("special-date");
      card.innerHTML = `
        <div class="day-number">${d}</div>
        <div class="day-name">${weekdayNames[date.getDay()]}</div>
        <div class="post-pin-icon hidden"><i class="fas fa-thumbtack"></i></div>
        <div class="special-day-indicators">
          ${specialDays.map(sd => `<span class="special-day-indicator" data-type="${sd.type}">${sd.type === 'birthday' ? '🎂' : sd.type === 'anniversary' ? '💑' : '⭐'}</span>`).join('')}
        </div>
      `;
    } else {
      card.innerHTML = `<div class="day-number">${d}</div><div class="day-name">${weekdayNames[date.getDay()]}</div><div class="post-pin-icon hidden"><i class="fas fa-thumbtack"></i></div>`;
    }
    
    calendarGrid.appendChild(card);
  }
  
  // Add next month dates (grayed out)
  for (let i = 1; i <= emptyCellsAfter; i++) {
    const card = document.createElement("div");
    card.className = "day-card other-month";
    const nextDate = new Date(year, month + 1, i);
    card.dataset.day = String(i).padStart(2, "0");
    card.dataset.dateKey = getStorageKey(nextDate.getFullYear(), nextDate.getMonth() + 1, i);
    
    if (nextDate.getDay() === 0 || nextDate.getDay() === 6) card.classList.add("weekend");
    
    card.innerHTML = `<div class="day-number">${i}</div><div class="day-name">${weekdayNames[nextDate.getDay()]}</div>`;
    
    calendarGrid.appendChild(card);
  }
  
  await markDaysWithMoments(year, month);
  
  // Animate today's date entrance
  const todayCard = calendarGrid.querySelector('.day-card.today');
  if (todayCard) {
    setTimeout(() => {
      todayCard.style.transition = 'all 0.5s cubic-bezier(0.68, -0.55, 0.265, 1.55)';
      todayCard.style.opacity = '1';
      todayCard.style.transform = 'scale(1)';
    }, 100);
  }
  
  // Mark national holidays
  await markHolidays(year, month);
  
  // Populate event sidebar
  await populateEventSidebar();
}

// Sidebar toggle functionality
document.addEventListener('DOMContentLoaded', () => {
  const sidebarToggle = document.getElementById('sidebarToggle');
  const eventSidebar = document.querySelector('.event-sidebar');
  
  if (sidebarToggle && eventSidebar) {
    sidebarToggle.addEventListener('click', () => {
      eventSidebar.classList.toggle('collapsed');
      sidebarToggle.innerHTML = eventSidebar.classList.contains('collapsed') ? 
        '<span>☰</span>' : '<span>✕</span>';
    });
  }
});


// ============================================
// IMAGE UPLOAD TO SUPABASE STORAGE
// ============================================

function generateImageFilename(originalName) {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const ext = originalName.split('.').pop().toLowerCase();
  const randomStr = generateRandomString(9);
  
  // Format: YYYYMMDD-HH_MM_SS-9randomstring
  return `${year}${month}${day}-${hours}_${minutes}_${seconds}-${randomStr}.${ext}`;
}

async function uploadImageToSupabase(file) {
  // Compress image first
  const processedFile = await compressImage(file);
  
  // Generate formatted filename
  const name = generateImageFilename(file.name);
  
  const { error } = { error: null }; // await supabaseClient
    .storage
    .from(window.SUPABASE_CONFIG.STORAGE_BUCKET)
    .upload(name, processedFile);
  
  if (error) throw error;
  
  const data = null; // supabaseClient
    .storage
    .from(window.SUPABASE_CONFIG.STORAGE_BUCKET)
    .getPublicUrl(name);
  
  return data.publicUrl;
}

// Extract image URLs from post content
function extractImageUrls(content) {
  if (!content) return [];
  const urls = [];
  const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/g;
  let match;
  while ((match = imgRegex.exec(content)) !== null) {
    urls.push(match[1]);
  }
  return urls;
}

// Delete images from Supabase Storage
async function deleteImagesFromStorage(urls) {
  const bucket = window.SUPABASE_CONFIG.STORAGE_BUCKET;
  const filesToDelete = [];
  
  for (const url of urls) {
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/');
      const filename = pathParts[pathParts.length - 1];
      if (filename) {
        filesToDelete.push(filename);
      }
    } catch (e) {
      console.error("Invalid URL:", url);
    }
  }
  
  if (filesToDelete.length === 0) return;
  
  try {
    const { error } = { error: null }; // await supabaseClient
      .storage
      .from(bucket)
      .remove(filesToDelete);
    
    if (error) {
      console.error("Error deleting images:", error);
    } else {
      console.log("Deleted images:", filesToDelete);
    }
  } catch (err) {
    console.error("Failed to delete images:", err);
  }
}

// ============================================
// MOMENTS FUNCTIONS (BACKEND API + localStorage fallback)
// ============================================

async function loadPosts(dateKey) {
  try {
    const response = await POSTS_API.listPosts({ date: dateKey });
    const posts = response.data || [];
    
    currentPosts = posts.map(p => POSTS_API.normalizePost(p));
    
    // Save to localStorage for offline access
    offlineStorage.savePosts(dateKey, currentPosts);
    
    return currentPosts;
  } catch (err) {
    console.warn("API load error, using offline mode:", err);
    isOfflineMode = true;
    // Fall back to localStorage
    currentPosts = offlineStorage.getPosts(dateKey);
    showToast('Connection error. Using offline mode.', 'info');
    return currentPosts;
  }
}

// Update post pin status
async function updatePostPin(post) {
  try {
    const data = { pinned: post.pinned };
    await POSTS_API.updatePost(post.id, data);
    
    // Also update localStorage
    const posts = offlineStorage.getPosts(post.dateKey);
    const existingIndex = posts.findIndex(p => p.id === post.id);
    if (existingIndex >= 0) {
      posts[existingIndex] = post;
    }
    offlineStorage.savePosts(post.dateKey, posts);
    
    return { success: true };
  } catch (err) {
    console.error("Pin update error:", err);
    throw err;
  }
}

async function savePostToSupabase(post) {
  const uploadId = `post-${post.id || Date.now()}`;
  addUploadItem(uploadId, truncateText(post.title || "Moment"), "post");
  updateModalHeader('Posting...');

  // If offline, save to localStorage
  if (isOfflineMode) {
    updateUploadProgress(uploadId, 50, "uploading", "Saving offline...");
    const posts = offlineStorage.getPosts(selectedDateKey);
    const existingIndex = posts.findIndex(p => p.id === post.id);
    if (existingIndex >= 0) {
      posts[existingIndex] = post;
    } else {
      posts.push(post);
    }
    offlineStorage.savePosts(selectedDateKey, posts);
    currentPosts = posts;
    updateUploadProgress(uploadId, 100, "completed", "Saved offline!");
    showToast('Moment saved locally.', 'success');
    return { success: true, offline: true };
  }

  try {
    updateUploadProgress(uploadId, 30, "uploading", "Saving...");

    const payload = POSTS_API.serializePost(post);
    // Set visibility from the selector
    payload.visibility = currentVisibility || 'public';

    let response;
    const isEditing = editingIndex !== null && currentPosts[editingIndex]?.id;
    if (isEditing) {
      response = await POSTS_API.updatePost(post.id, payload);
    } else {
      response = await POSTS_API.createPost(payload);
      // Update post id with server-generated id
      if (response.data && response.data.id) {
        post.id = response.data.id;
      }
    }

    updateUploadProgress(uploadId, 100, "completed", "Saved!");

    // Also save to localStorage for offline access
    const posts = offlineStorage.getPosts(selectedDateKey);
    const existingIndex = posts.findIndex(p => p.id === post.id);
    if (existingIndex >= 0) {
      posts[existingIndex] = post;
    } else {
      posts.push(post);
    }
    offlineStorage.savePosts(selectedDateKey, posts);

    return { success: true };
  } catch (err) {
    console.error("Save error:", err);
    // Fall back to offline mode on network error
    isOfflineMode = true;
    const posts = offlineStorage.getPosts(selectedDateKey);
    const existingIndex = posts.findIndex(p => p.id === post.id);
    if (existingIndex >= 0) {
      posts[existingIndex] = post;
    } else {
      posts.push(post);
    }
    offlineStorage.savePosts(selectedDateKey, posts);
    currentPosts = posts;
    updateUploadProgress(uploadId, 100, "completed", "Saved offline!");
    showToast('Connection error. Saved locally.', 'info');
    return { success: true, offline: true };
  }
}

async function markDaysWithMoments(year, month) {
  const mm = String(month + 1).padStart(2, "0");
  const startDate = `${year}-${mm}-01`;
  // Calculate last day of month
  const lastDay = new Date(year, month + 1, 0).getDate();
  const endDate = `${year}-${mm}-${String(lastDay).padStart(2, '0')}`;
  const datesSet = new Set();
  
  try {
    // Fetch posts for the month range via Posts API
    // We need to fetch all visible posts; pass no date filter so we get
    // the full list, then filter client-side for the month.
    // Alternatively, the API supports date param — but markDays is called
    // for the whole month, so list all and process.
    const response = await POSTS_API.listPosts({ limit: 1000 });
    const posts = response.data || [];
    
    posts.forEach(p => {
      const dk = p.date_key || p.dateKey;
      if (dk && dk >= startDate && dk <= endDate) {
        datesSet.add(dk.slice(8, 10));
      }
    });
  } catch (err) {
    console.warn("Failed to load posts from API, using offline data:", err);
    
    // Fall back to offline data
    const allDates = offlineStorage.getAllDates();
    allDates.forEach(dateKey => {
      const [y, m] = dateKey.split('-');
      if (y === year && m === mm) {
        datesSet.add(dateKey.slice(8, 10));
      }
    });
  }
  
  document.querySelectorAll(".day-card").forEach(card => {
    if (card.classList.contains("empty")) return;
    const hasMoment = datesSet.has(card.dataset.day);
    card.classList.toggle("has-moment", hasMoment);
    const pinIcon = card.querySelector(".post-pin-icon");
    if (pinIcon) {
      pinIcon.classList.toggle("hidden", !hasMoment);
    }
  });
}

function formatDate(iso) {
  const d = new Date(iso);
  return `${d.getDate()} ${monthNames[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
}

function formatTimeOnly(iso) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
}

function renderPostsList() {
  postsContainer.innerHTML = "";
  if (!currentPosts.length) {
    const noPostsText = 'No moments yet <i class="fas fa-heart"></i>';
    postsContainer.innerHTML = `<p class="no-posts">${noPostsText}</p>`;
    return;
  }
  
  const sorted = [...currentPosts].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
  
  sorted.forEach((post, idx) => {
    const originalIdx = currentPosts.indexOf(post);
    const card = document.createElement("div");
    card.className = "post-card";
    card.dataset.index = originalIdx;
    
    // Check if content has images
    const hasImage = post.content && post.content.includes('<img');
    
    // Extract text only (remove HTML tags) and get first 2 lines
    let textPreview = '';
    if (post.content) {
      const temp = document.createElement('div');
      temp.innerHTML = post.content;
      textPreview = temp.textContent || temp.innerText || '';
      textPreview = textPreview.substring(0, 100);
      if (textPreview.length === 100) textPreview += '...';
    }
    
    const actions = isAdminMode ? `
      <div class="post-actions">
        <button class="post-pin">${post.pinned ? "<i class='fas fa-heart'></i>" : "<i class='fas fa-thumbtack'></i>"}</button>
        <button class="post-edit" title="Edit"><i class="fas fa-edit"></i></button>
        <button class="post-delete" title="Delete"><i class="fas fa-trash"></i></button>
      </div>
    ` : '';
    
    // Image indicator label
    const imageLabel = hasImage ? '<span class="image-label"><i class="fas fa-image"></i> Image</span>' : '';
    
    // Edited indicator with username and time
    let editedIndicator = '';
    if (post.editedBy) {
      let editedByText = '';
      if (typeof post.editedBy === 'string') {
        editedByText = post.editedBy;
      } else if (typeof post.editedBy === 'object' && post.editedBy.username) {
        editedByText = post.editedBy.username;
      } else {
        editedByText = String(post.editedBy);
      }
      editedIndicator = ` · <span style="color:#ff7fa8;font-style:italic;">edited by ${editedByText} at ${formatTimeOnly(post.editedAt)}</span>`;
    }
    
    // Handle lovedBy - ensure it's a string
    let lovedByText = '';
    if (post.lovedBy) {
      if (typeof post.lovedBy === 'string') {
        lovedByText = post.lovedBy;
      } else if (typeof post.lovedBy === 'object' && post.lovedBy.username) {
        lovedByText = post.lovedBy.username;
      } else {
        lovedByText = String(post.lovedBy);
      }
    }
    
    card.innerHTML = `
      <div class="post-card-wrapper">
        ${actions}
        <div class="post-title">${truncateText(post.title || '')} ${imageLabel}</div>
        <div class="post-content">${textPreview}</div>
        <div class="post-meta">${formatDate(post.createdAt)}${lovedByText ? ' · Loved by ' + lovedByText : ''}${post.pinned ? ' · <i class="fas fa-thumbtack"></i>' : ''}</div>
        ${editedIndicator ? `<div class="post-edited">${editedIndicator}</div>` : ''}
      </div>
    `;
    
    // Long press to show actions on mobile
    let pressTimer;
    let isLongPress = false;
    
    // Mouse events for desktop
    card.addEventListener('click', (e) => {
      if (e.target.closest('.post-actions')) return;
      if (!isLongPress) {
        openPostDetailModal(post);
      }
      isLongPress = false;
    });
    
    // Touch events for mobile
    card.addEventListener('touchstart', (e) => {
      if (e.target.closest('.post-actions')) return;
      isLongPress = false;
      pressTimer = setTimeout(() => {
        isLongPress = true;
        // Create or get the global popup container to avoid stacking context issues
        let popupContainer = document.getElementById('popupContainer');
        if (!popupContainer) {
          popupContainer = document.createElement('div');
          popupContainer.id = 'popupContainer';
          popupContainer.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            pointer-events: none;
            z-index: 999999;
          `;
          document.body.appendChild(popupContainer);
        }
        
        // Create popup actions
        const popupActions = document.createElement('div');
        popupActions.className = 'post-actions-popup';
        popupActions.innerHTML = actions;
        popupActions.style.pointerEvents = 'auto';
        
        // Remove any existing popups first
        const existingPopup = document.querySelector('.post-actions-popup');
        if (existingPopup) {
          existingPopup.remove();
        }
        
        // Position popup centered on the post
        const rect = card.getBoundingClientRect();
        const popupWidth = 150; // Approximate width of the popup
        const popupHeight = 44; // Approximate height of the popup
        const centerX = rect.left + (rect.width / 2) - (popupWidth / 2);
        const centerY = rect.top + (rect.height / 2) - (popupHeight / 2);
        
        popupActions.style.cssText = `
          position: fixed;
          top: ${centerY}px;
          left: ${centerX}px;
          width: ${popupWidth}px;
          z-index: 999999;
          background: white;
          border-radius: 12px;
          box-shadow: 0 4px 20px rgba(0,0,0,0.15);
          padding: 8px;
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 8px;
          animation: popIn 0.2s ease;
        `;
        
        // Append to the popup container to ensure highest z-index
        popupContainer.appendChild(popupActions);
        
        // Add visual feedback to card
        card.style.backgroundColor = 'rgba(255, 182, 193, 0.1)';
        
        // Remove popup when clicking outside
        const removePopup = (e) => {
          if (!popupActions.contains(e.target)) {
            popupActions.remove();
            card.style.backgroundColor = '';
            document.removeEventListener('click', removePopup);
          }
        };
        
        setTimeout(() => {
          document.addEventListener('click', removePopup);
        }, 100);
        
        // Vibrate if supported
        if (navigator.vibrate) {
          navigator.vibrate(50);
        }
      }, 500); // 500ms long press
    }, { passive: true });
    
    card.addEventListener('touchend', (e) => {
      clearTimeout(pressTimer);
      if (!isLongPress && !e.target.closest('.post-actions')) {
        // It was a tap, not a long press
        openPostDetailModal(post);
      }
    });
    
    card.addEventListener('touchmove', (e) => {
      // Cancel long press if finger moves
      clearTimeout(pressTimer);
    }, { passive: true });
    
        
    postsContainer.appendChild(card);
  });
}

function enterFeedMode() {
  editingIndex = null;
  postsContainer.classList.remove("hidden");
  createPanel.classList.add("hidden");
  addMomentBtn.classList.toggle("hidden", !isAdminMode);
  renderPostsList();
}

function setPostVisibility(value) {
  if (value !== 'public' && value !== 'members') return;
  currentVisibility = value;
  document.querySelectorAll('.vis-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.visibility === value);
  });
}

function enterCreateMode(isEdit) {
  postsContainer.classList.add("hidden");
  createPanel.classList.remove("hidden");
  addMomentBtn.classList.add("hidden");
  
  // Handle "Loved by" field visibility
  if (postLovedByInput) {
    // Hide "Loved by" field for both create and edit
    postLovedByInput.style.display = "none";
    postLovedByInput.value = (currentUser && currentUser.username) ? currentUser.username : (currentUser || "");
    postLovedByInput.readOnly = false;
    postLovedByInput.style.backgroundColor = "";
    postLovedByInput.style.cursor = "";
  }
  
  if (!isEdit) {
    postTitleInput.value = "";
    editor.innerHTML = "";
    editingIndex = null;
    currentVisibility = 'public';
  }
  
  // Load current visibility from post when editing
  if (isEdit && editingIndex !== null && currentPosts[editingIndex]) {
    const vis = currentPosts[editingIndex].visibility || 'public';
    setPostVisibility(vis);
  } else {
    setPostVisibility(currentVisibility || 'public');
  }
}

// ============================================
// EDITOR FUNCTIONS
// ============================================

function formatText(command) {
  document.execCommand(command, false, null);
  editor.focus();
}

function applyFontSize() {
  const select = document.getElementById("fontSizeSelect");
  const size = select.value;
  document.execCommand("fontSize", false, "7");
  const fonts = editor.querySelectorAll("font[size='7']");
  fonts.forEach((f) => {
    f.removeAttribute("size");
    f.style.fontSize = size;
  });
  editor.focus();
}

function toggleEmojiPicker() {
  const emojiPicker = document.getElementById("emojiPicker");
  if (emojiPicker) {
    emojiPicker.classList.toggle("hidden");
  }
}

function insertEmoji(emoji) {
  // Use last focused field instead of document.activeElement
  // because clicking the emoji button steals focus
  const targetField = lastFocusedField || editor;
  
  // Check if target is input/textarea
  if (targetField && (
    targetField.tagName === 'INPUT' || 
    targetField.tagName === 'TEXTAREA'
  )) {
    // For input/textarea, insert at cursor position
    const start = targetField.selectionStart;
    const end = targetField.selectionEnd;
    const value = targetField.value;
    targetField.value = value.substring(0, start) + emoji + value.substring(end);
    // Set cursor position after the inserted emoji
    targetField.selectionStart = targetField.selectionEnd = start + emoji.length;
    targetField.focus();
  } else {
    // For contenteditable (editor) or fallback
    editor.focus();
    document.execCommand("insertText", false, emoji);
  }
}

async function insertImage() {
  const imageInput = document.getElementById("imageInput");
  imageInput.click();
}

// Function to update modal header
function updateModalHeader(text) {
  const modalTitle = document.querySelector('#noteModal .modal-header h3');
  if (modalTitle) {
    modalTitle.textContent = text;
  }
}

// Function to reset modal header
function resetModalHeader() {
  const modalTitle = document.querySelector('#noteModal .modal-header h3');
  if (modalTitle) {
    modalTitle.textContent = editingIndex !== null ? 'Edit Moment' : 'Create Moment';
  }
}

function clearNoteUploadProgress() {
  // Clear both upload modals
  const imageModal = document.getElementById("imageUploadModal");
  const imageList = document.getElementById("imageUploadList");
  const postModal = document.getElementById("postUploadModal");
  const postList = document.getElementById("postUploadList");
  
  if (imageList) imageList.innerHTML = '';
  if (imageModal) imageModal.classList.add("hidden");
  
  if (postList) postList.innerHTML = '';
  if (postModal) postModal.classList.add("hidden");
  
  activeUploads.clear();
}

function clearEditor() {
  showConfirmModal("Clear Editor?", "Are you sure you want to clear all editor content?", (confirmed) => {
    if (confirmed) {
      editor.innerHTML = "";
      clearNoteUploadProgress();
      resetModalHeader();
      showToast("Editor cleared", "success");
    }
  });
}


// ============================================
// MODAL STATE RESET
// ============================================

function resetModalState() {
  // Reset all modal elements to default hidden state
  postsContainer.innerHTML = "";
  postsContainer.classList.add("hidden");
  createPanel.classList.add("hidden");
  addMomentBtn.classList.add("hidden");
  editingIndex = null;
  
  // Clear editor
  if (editor) editor.innerHTML = "";
  if (postTitleInput) postTitleInput.value = "";
  if (postLovedByInput) {
    postLovedByInput.value = "";
    postLovedByInput.readOnly = false;
    postLovedByInput.style.backgroundColor = "";
    postLovedByInput.style.cursor = "";
  }
}

function showLoadingState() {
  postsContainer.innerHTML = '<p class="no-posts" style="opacity: 0.7;">⏳ Loading moments...</p>';
  postsContainer.classList.remove("hidden");
  createPanel.classList.add("hidden");
  addMomentBtn.classList.add("hidden");
}

// ============================================
// EVENT HANDLERS (initialized in window.load)
// ============================================

// ============================================
// POST DETAIL MODAL
// ============================================

// Helper function to truncate text to max characters
function truncateText(text, maxLength = 50) {
  if (!text || text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

// Global function to handle post clicks from event list
window.handlePostClick = function(postId, dateKey, title) {
  // Load posts directly from storage
  const posts = offlineStorage.getPosts(dateKey);
  
  let post = null;
  
  // Try to find by ID first
  if (postId) {
    post = posts.find(p => p.id === postId);
  }
  
  // If not found by ID, try by title
  if (!post) {
    post = posts.find(p => p.title === title);
  }
  
  if (post) {
    openPostDetailModal(post);
  }
};

function openPostDetailModal(post) {
  let detailModal = document.getElementById('postDetailModal');
  if (!detailModal) {
    detailModal = document.createElement('div');
    detailModal.id = 'postDetailModal';
    detailModal.className = 'modal hidden';
    detailModal.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <div style="flex: 1; padding-right: 20px;">
            <h3 id="detailModalTitle">Moment Details</h3>
          </div>
          <button type="button" class="close-btn" onclick="closePostDetailModal()">✕</button>
        </div>
        <div id="detailModalMeta" class="modal-meta" style="background: #fff0f5; padding: 8px 16px; border-bottom: 1px solid #ffb8d4; border-radius:5px; color: #b17093; font-size: 12px; margin-top: 8px;">
        </div>
        <div class="modal-body" id="detailModalBody">
        </div>
      </div>
    `;
    document.body.appendChild(detailModal);
    
    detailModal.addEventListener('click', (e) => {
      if (e.target === detailModal) closePostDetailModal();
    });
  }
  
  const titleEl = document.getElementById('detailModalTitle');
  const metaEl = document.getElementById('detailModalMeta');
  const bodyEl = document.getElementById('detailModalBody');
  
  // Replace any non-breaking spaces with regular spaces
  const cleanTitle = truncateText(post.title || 'Moment Details').replace(/\u00A0/g, ' ').replace(/&nbsp;/g, ' ');
  titleEl.textContent = cleanTitle;
  
  // Debug: Log the title and its length
  console.log('Title:', cleanTitle);
  console.log('Title length:', cleanTitle.length);
  console.log('Title char codes:', Array.from(cleanTitle).map(c => c.charCodeAt(0)));
  
  // Force inline styles to override any CSS
  titleEl.style.cssText = `
    white-space: pre-wrap !important;
    word-wrap: break-word !important;
    overflow-wrap: break-word !important;
    word-break: break-all !important;
    max-width: 100% !important;
    width: auto !important;
    display: block !important;
    color: #c2185b !important;
    font-size: 24px !important;
    line-height: 1.4 !important;
    overflow: visible !important;
    text-overflow: clip !important;
  `;
  
  // Debug: Check computed styles after setting inline styles
  setTimeout(() => {
    const computed = window.getComputedStyle(titleEl);
    console.log('Computed whiteSpace:', computed.whiteSpace);
    console.log('Computed wordWrap:', computed.wordWrap);
    console.log('Computed overflowWrap:', computed.overflowWrap);
    console.log('Computed wordBreak:', computed.wordBreak);
    console.log('Computed maxWidth:', computed.maxWidth);
    console.log('Computed width:', computed.width);
    console.log('Client width:', titleEl.clientWidth);
    console.log('Scroll width:', titleEl.scrollWidth);
  }, 100);
  
  // Edited indicator for detail modal with username and time
  let editedText = '';
  if (post.editedBy) {
    let editedByText = '';
    if (typeof post.editedBy === 'string') {
      editedByText = post.editedBy;
    } else if (typeof post.editedBy === 'object' && post.editedBy.username) {
      editedByText = post.editedBy.username;
    } else {
      editedByText = String(post.editedBy);
    }
    editedText = ` · edited by ${editedByText} at ${formatTimeOnly(post.editedAt)}`;
  }
  
  // Handle lovedBy - ensure it's a string
  let lovedByText = '';
  if (post.lovedBy) {
    if (typeof post.lovedBy === 'string') {
      lovedByText = post.lovedBy;
    } else if (typeof post.lovedBy === 'object' && post.lovedBy.username) {
      lovedByText = post.lovedBy.username;
    } else {
      lovedByText = String(post.lovedBy);
    }
  }
  
  // Set all meta info in the section below header (light pink area)
  metaEl.innerHTML = `created: ${formatDate(post.createdAt)}${editedText}${lovedByText ? ' · Loved by ' + lovedByText : ''}${post.pinned ? ' · <i class="fas fa-thumbtack"></i>' : ''}`;
  
  // White body area: only post content
  bodyEl.innerHTML = `
    <div class="post-detail-content" style="font-size: 14px; line-height: 1.6; color: #5a2341;">
      ${post.content || ''}
    </div>
  `;
  
  detailModal.classList.remove('hidden');
}

function closePostDetailModal() {
  const detailModal = document.getElementById('postDetailModal');
  if (detailModal) {
    detailModal.classList.add('hidden');
  }
}

window.closePostDetailModal = closePostDetailModal;

// ============================================
// UPLOAD PROGRESS
// ============================================

function addUploadItem(id, name, type) {
  // Use different modals based on type
  let modal, list;
  
  if (type === "image") {
    modal = document.getElementById("imageUploadModal");
    list = document.getElementById("imageUploadList");
  } else {
    modal = uploadProgressPanel; // Use the global uploadProgressPanel
    list = document.getElementById("uploadProgressList");
  }
  
  if (!modal || !list) return;
  
  modal.classList.remove("hidden");
  
  const item = document.createElement("div");
  item.className = "upload-modal-item uploading";
  item.id = `upload-${id}`;
  item.setAttribute("data-percent", "0%");
  item.innerHTML = `
    <div class="upload-modal-icon">${type === "image" ? "<i class='fas fa-image'></i>" : "<i class='fas fa-file-alt'></i>"}</div>
    <div class="upload-modal-info">
      <div class="upload-modal-name">${name}</div>
      <div class="upload-modal-status">⏳ Waiting...</div>
      <div class="upload-modal-progress"><div class="upload-modal-progress-fill" style="width:0%"></div></div>
    </div>
    <div class="upload-modal-percent">0%</div>
  `;
  list.appendChild(item);
  activeUploads.set(id, { element: item, modal: modal, list: list });
}

// Global toast reference
let currentToast = null;

// Toast notification function
function showToast(message, type = "info") {
  // Remove existing toast if any
  if (currentToast) {
    currentToast.remove();
    currentToast = null;
  }
  
  // Create toast element
  const toast = document.createElement("div");
  toast.className = `center-toast ${type}`;
  toast.innerHTML = `
    <div class="toast-content">
      <span class="toast-icon">${type === "error" ? "<i class='fas fa-times-circle'></i>" : type === "success" ? "<i class='fas fa-check-circle'></i>" : "<i class='fas fa-info-circle'></i>"}</span>
      <span class="toast-message">${message}</span>
    </div>
  `;
  
  // Add styles
  toast.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: ${type === "error" ? "#fee2e2" : type === "success" ? "#dcfce7" : "#e0f2fe"};
    color: ${type === "error" ? "#991b1b" : type === "success" ? "#166534" : "#075985"};
    padding: 16px 24px;
    border-radius: 12px;
    box-shadow: 0 10px 40px rgba(0,0,0,0.2);
    z-index: 99999;
    font-size: 14px;
    font-weight: 500;
    animation: toastFadeIn 0.3s ease;
    border: 2px solid ${type === "error" ? "#fecaca" : type === "success" ? "#bbf7d0" : "#bae6fd"};
  `;
  
  document.body.appendChild(toast);
  currentToast = toast;
  
  // Function to remove toast on any user action
  const removeToastOnAction = () => {
    if (currentToast && currentToast.parentNode) {
      currentToast.style.animation = "toastFadeOut 0.3s ease";
      setTimeout(() => {
        if (currentToast && currentToast.parentNode) {
          currentToast.remove();
        }
        currentToast = null;
      }, 300);
    }
    // Remove listeners after toast is dismissed
    document.removeEventListener("click", removeToastOnAction, true);
    document.removeEventListener("keydown", removeToastOnAction, true);
  };
  
  // Add listeners to remove toast on any click or keypress
  setTimeout(() => {
    document.addEventListener("click", removeToastOnAction, true);
    document.addEventListener("keydown", removeToastOnAction, true);
  }, 100);
  
  // Auto remove after 3 seconds if no action
  setTimeout(() => {
    if (currentToast === toast) {
      removeToastOnAction();
    }
  }, 3000);
}

// Add toast animations to document
if (!document.getElementById("toastStyles")) {
  const style = document.createElement("style");
  style.id = "toastStyles";
  style.textContent = `
    @keyframes toastFadeIn {
      from { opacity: 0; transform: translate(-50%, -40%); }
      to { opacity: 1; transform: translate(-50%, -50%); }
    }
    @keyframes toastFadeOut {
      from { opacity: 1; transform: translate(-50%, -50%); }
      to { opacity: 0; transform: translate(-50%, -60%); }
    }
  `;
  document.head.appendChild(style);
}

// Custom Confirm Modal (centered) with callback
function showConfirmModal(title, message, callback, confirmButtonText = "<i class='fas fa-trash'></i> Delete") {
  // Remove existing modal if any
  const existingModal = document.getElementById("confirmModal");
  if (existingModal) existingModal.remove();
  
  // Create modal
  const modal = document.createElement("div");
  modal.id = "confirmModal";
  modal.style.cssText = `
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 99999;
    animation: fadeIn 0.2s ease;
  `;
  
  modal.innerHTML = `
    <div style="
      background: white;
      border-radius: 16px;
      padding: 24px;
      max-width: 320px;
      width: 90%;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
      animation: popIn 0.3s ease;
      text-align: center;
    ">
      <div style="font-size: 48px; margin-bottom: 12px;"><i class="fas fa-exclamation-triangle"></i></div>
      <h3 style="margin: 0 0 8px 0; color: #4a1f3b; font-size: 18px;">${title}</h3>
      <p style="margin: 0 0 20px 0; color: #7b345b; font-size: 14px; line-height: 1.5;">${message}</p>
      <div style="display: flex; gap: 12px; justify-content: center;">
        <button id="confirmCancel" style="
          padding: 10px 20px;
          border: 1px solid #ffb8d4;
          background: white;
          color: #b44678;
          border-radius: 10px;
          cursor: pointer;
          font-size: 14px;
          font-weight: 500;
        ">Cancel</button>
        <button id="confirmYes" style="
          padding: 10px 20px;
          border: none;
          background: linear-gradient(135deg, #ff7fa8, #ffb3c8);
          color: white;
          border-radius: 10px;
          cursor: pointer;
          font-size: 14px;
          font-weight: 600;
        ">${confirmButtonText}</button>
      </div>
    </div>
  `;
  
  // Add animations
  const animStyle = document.createElement("style");
  animStyle.textContent = `
    @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes popIn { from { opacity: 0; transform: scale(0.9); } to { opacity: 1; transform: scale(1); } }
  `;
  modal.appendChild(animStyle);
  
  document.body.appendChild(modal);
  
  // Event handlers
  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      modal.remove();
      if (callback) callback(false);
    }
  });
  
  document.getElementById("confirmCancel").addEventListener("click", () => {
    modal.remove();
    if (callback) callback(false);
  });
  
  document.getElementById("confirmYes").addEventListener("click", () => {
    modal.remove();
    if (callback) callback(true);
  });
}

function updateUploadProgress(id, progress, status, message) {
  const upload = activeUploads.get(id);
  if (!upload) return;
  
  const item = upload.element;
  const progressFill = item.querySelector(".upload-modal-progress-fill");
  const statusText = item.querySelector(".upload-modal-status");
  const percentText = item.querySelector(".upload-modal-percent");
  const icon = item.querySelector(".upload-modal-icon");
  
  if (progressFill) progressFill.style.width = `${progress}%`;
  if (statusText) statusText.textContent = message;
  if (percentText) percentText.textContent = `${progress}%`;
  
  item.className = `upload-modal-item ${status}`;
  
  if (status === "completed") {
    // Show success icon
    if (icon) icon.textContent = "✅";
    
    setTimeout(() => {
      item.style.opacity = "0";
      item.style.transform = "translateX(20px)";
      setTimeout(() => {
        item.remove();
        activeUploads.delete(id);
        // Hide modal if no more uploads
        if (activeUploads.size === 0) {
          uploadProgressPanel.classList.add("hidden");
        }
      }, 300);
    }, 1500);
  }
}

// ============================================
// HOLIDAY EXPORT/IMPORT FUNCTIONS
// ============================================

// Export holidays to JSON file
async function exportHolidays() {
  const holidays = await getNationalHolidays(currentYear);
  const exportData = {
    year: currentYear,
    holidays: holidays.map(h => ({
      date: h.dateKey,
      name: h.name,
      type: h.type
    }))
  };
  
  const dataStr = JSON.stringify(exportData, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);
  
  const link = document.createElement('a');
  link.href = url;
  link.download = `holidays_${currentYear}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  
  showToast('Hari libur berhasil diexport!', 'success');
}

// Import holidays from JSON file
function importHolidays(file) {
  const reader = new FileReader();
  
  reader.onload = async function(e) {
    try {
      const importData = JSON.parse(e.target.result);
      
      // Validate structure
      if (!importData.holidays || !Array.isArray(importData.holidays)) {
        throw new Error('Format file tidak valid');
      }
      
      // Save to Supabase
      const tableName = window.SUPABASE_CONFIG?.TABLES?.HOLIDAYS || 'holidays';
      
      for (const holiday of importData.holidays) {
        // await supabaseClient
          .from(tableName)
          .upsert({
            date: holiday.date,
            name: holiday.name,
            type: holiday.type,
            year: importData.year || currentYear,
            created_at: new Date().toISOString()
          }, {
            onConflict: 'date'
          });
      }
      
      showToast(`${importData.holidays.length} hari libur berhasil diimport!`, 'success');
      
      // Refresh calendar
      await renderCalendar(currentYear, currentMonth);
      
    } catch (error) {
      console.error('Import error:', error);
      showToast('Gagal import: ' + error.message, 'error');
    }
  };
  
  reader.readAsText(file);
}

// Clear all holidays from database
async function clearHolidays() {
  // Create custom confirmation dialog
  const dialog = document.createElement('div');
  dialog.className = 'confirm-dialog-overlay';
  dialog.innerHTML = `
    <div class="confirm-dialog">
      <div class="confirm-dialog-header">
        <i class="fas fa-exclamation-triangle" style="color: #ff6b9d; font-size: 24px;"></i>
        <h3>Konfirmasi Hapus Hari Libur</h3>
      </div>
      <div class="confirm-dialog-body">
        <p>Apakah Anda yakin ingin menghapus <strong>SEMUA</strong> hari libur dari database?</p>
        <p style="color: #666; font-size: 14px; margin-top: 10px;">
          • Semua hari libur yang diimport akan dihapus<br>
          • Kalender akan kembali ke hari libur default<br>
          • Tindakan ini <strong>tidak dapat dibatalkan</strong>
        </p>
      </div>
      <div class="confirm-dialog-footer">
        <button class="confirm-btn cancel" style="background: #e0e0e0; color: #333;">
          <i class="fas fa-times"></i> Batal
        </button>
        <button class="confirm-btn delete" style="background: #ff6b9d; color: white;">
          <i class="fas fa-trash"></i> Hapus Semua
        </button>
      </div>
    </div>
  `;
  
  // Add to body
  document.body.appendChild(dialog);
  
  // Handle button clicks
  const cancelBtn = dialog.querySelector('.cancel');
  const deleteBtn = dialog.querySelector('.delete');
  
  const cleanup = () => {
    document.body.removeChild(dialog);
  };
  
  cancelBtn.addEventListener('click', cleanup);
  
  deleteBtn.addEventListener('click', async () => {
    try {
      const tableName = window.SUPABASE_CONFIG?.TABLES?.HOLIDAYS || 'holidays';
      
      // Delete ALL holidays from database (using .gte to delete all)
      const { error } = { error: null }; // await supabaseClient
        .from(tableName)
        .delete()
        .gte('year', 1900); // Delete all years from 1900 onwards
      
      if (error) {
        throw error;
      }
      
      showToast('Semua hari libur berhasil dihapus!', 'success');
      
      // Refresh calendar to show default holidays
      await renderCalendar(currentYear, currentMonth);
      
    } catch (error) {
      console.error('Clear holidays error:', error);
      showToast('Gagal menghapus hari libur: ' + error.message, 'error');
    }
    
    cleanup();
  });
  
  // Close on overlay click
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      cleanup();
    }
  });
}

// Setup export/import buttons
document.addEventListener('DOMContentLoaded', () => {
  const exportBtn = document.getElementById('exportHolidays');
  const importBtn = document.getElementById('importHolidays');
  const addBtn = document.getElementById('addHoliday');
  const fileInput = document.getElementById('holidayFileInput');
  
  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      await exportHolidays();
    });
  }
  
  if (importBtn && fileInput) {
    importBtn.addEventListener('click', () => {
      fileInput.click();
    });
    
    fileInput.addEventListener('change', (e) => {
      if (e.target.files[0]) {
        importHolidays(e.target.files[0]);
        e.target.value = ''; // Reset input
      }
    });
  }
  
  if (addBtn) {
    addBtn.addEventListener('click', () => {
      showAddHolidayModal();
    });
  }
});

// Add Holiday Modal Functions
function showAddHolidayModal() {
  const modal = document.getElementById('addHolidayModal');
  if (modal) {
    modal.classList.remove('hidden');
    // Set default date to today
    const dateInput = document.getElementById('holidayDate');
    if (dateInput) {
      dateInput.valueAsDate = new Date();
    }
  }
}

function hideAddHolidayModal() {
  const modal = document.getElementById('addHolidayModal');
  if (modal) {
    modal.classList.add('hidden');
    // Clear form
    document.getElementById('holidayDate').value = '';
    document.getElementById('holidayName').value = '';
    document.getElementById('holidayType').value = 'national';
  }
}

// Save holiday to database
async function saveHoliday() {
  const date = document.getElementById('holidayDate').value;
  const name = document.getElementById('holidayName').value.trim();
  const type = document.getElementById('holidayType').value;
  const saveBtn = document.getElementById('saveHoliday');
  
  // Validation
  if (!date || !name) {
    showToast('Tanggal dan nama hari libur harus diisi!', 'error');
    // Shake the empty fields
    if (!date) {
      document.getElementById('holidayDate').classList.add('shake');
      setTimeout(() => document.getElementById('holidayDate').classList.remove('shake'), 500);
    }
    if (!name) {
      document.getElementById('holidayName').classList.add('shake');
      setTimeout(() => document.getElementById('holidayName').classList.remove('shake'), 500);
    }
    return;
  }
  
  // Show loading state
  const originalContent = saveBtn.innerHTML;
  saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menyimpan...';
  saveBtn.disabled = true;
  
  try {
    const tableName = window.SUPABASE_CONFIG?.TABLES?.HOLIDAYS || 'holidays';
    const year = new Date(date).getFullYear();
    
    const { error } = { error: null }; // await supabaseClient
      .from(tableName)
      .upsert({
        date: date,
        name: name,
        type: type,
        year: year,
        created_at: new Date().toISOString()
      }, {
        onConflict: 'date'
      });
    
    if (error) {
      throw error;
    }
    
    // Success animation
    saveBtn.innerHTML = '<i class="fas fa-check"></i> Berhasil!';
    saveBtn.style.background = 'linear-gradient(135deg, #4CAF50, #45a049)';
    
    showToast(`Hari libur "${name}" berhasil ditambahkan!`, 'success');
    
    // Wait a bit before closing
    setTimeout(() => {
      hideAddHolidayModal();
      // Reset button
      saveBtn.innerHTML = originalContent;
      saveBtn.style.background = '';
      saveBtn.disabled = false;
    }, 800);
    
    // Refresh calendar
    await renderCalendar(currentYear, currentMonth);
    
  } catch (error) {
    console.error('Save holiday error:', error);
    showToast('Gagal menambah hari libur: ' + error.message, 'error');
    
    // Reset button on error
    saveBtn.innerHTML = originalContent;
    saveBtn.disabled = false;
    saveBtn.classList.add('shake');
    setTimeout(() => saveBtn.classList.remove('shake'), 500);
  }
}

// Setup modal event listeners
document.addEventListener('DOMContentLoaded', () => {
  // Holiday modal buttons
  const closeBtn = document.getElementById('closeAddHolidayModal');
  const cancelBtn = document.getElementById('cancelAddHoliday');
  const saveBtn = document.getElementById('saveHoliday');
  
  if (closeBtn) closeBtn.addEventListener('click', hideAddHolidayModal);
  if (cancelBtn) cancelBtn.addEventListener('click', hideAddHolidayModal);
  if (saveBtn) saveBtn.addEventListener('click', saveHoliday);
  
  // Close on outside click
  const modal = document.getElementById('addHolidayModal');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        hideAddHolidayModal();
      }
    });
  }
  
  // Special Day modal buttons
  const closeSpecialBtn = document.getElementById('closeAddSpecialDayModal');
  const cancelSpecialBtn = document.getElementById('cancelAddSpecialDay');
  const saveSpecialBtn = document.getElementById('saveSpecialDay');
  
  if (closeSpecialBtn) closeSpecialBtn.addEventListener('click', hideAddSpecialDayModal);
  if (cancelSpecialBtn) cancelSpecialBtn.addEventListener('click', hideAddSpecialDayModal);
  if (saveSpecialBtn) saveSpecialBtn.addEventListener('click', saveSpecialDayFromModal);
  
  // Close on outside click for special day modal
  const specialModal = document.getElementById('addSpecialDayModal');
  if (specialModal) {
    specialModal.addEventListener('click', (e) => {
      if (e.target === specialModal) {
        hideAddSpecialDayModal();
      }
    });
  }
  
  // Special Day buttons
  const addSpecialDayBtn = document.getElementById('addSpecialDay');
  const exportSpecialDaysBtn = document.getElementById('exportSpecialDays');
  const importSpecialDaysBtn = document.getElementById('importSpecialDays');
  const specialDayFileInput = document.getElementById('specialDayFileInput');
  
  if (addSpecialDayBtn) addSpecialDayBtn.addEventListener('click', showAddSpecialDayModal);
  if (exportSpecialDaysBtn) exportSpecialDaysBtn.addEventListener('click', exportSpecialDays);
  if (importSpecialDaysBtn && specialDayFileInput) {
    importSpecialDaysBtn.addEventListener('click', () => specialDayFileInput.click());
    specialDayFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        importSpecialDays(e.target.files[0]);
      }
    });
  }
});

// ============================================
// NATIONAL HOLIDAYS
// ============================================
const NATIONAL_HOLIDAYS = {
  // Fixed dates (month-day format) - National holidays only
  '1-1': { name: 'Tahun Baru Masehi', type: 'national' },
  '5-1': { name: 'Hari Buruh', type: 'national' },
  '5-2': { name: 'Hari Pendidikan Nasional', type: 'national' },
  '5-20': { name: 'Hari Kebangkitan Nasional', type: 'national' },
  '6-1': { name: 'Hari Lahir Pancasila', type: 'national' },
  '7-22': { name: 'Hari Anak Nasional', type: 'national' },
  '8-17': { name: 'Hari Kemerdekaan RI', type: 'national' },
  '10-1': { name: 'Hari Kesaktian Pancasila', type: 'national' },
  '10-28': { name: 'Hari Sumpah Pemuda', type: 'national' },
  '11-10': { name: 'Hari Pahlawan', type: 'national' },
  '12-22': { name: 'Hari Ibu', type: 'national' },
  '12-25': { name: 'Hari Natal', type: 'national' }
};

// Function to get holidays for a specific year
async function getNationalHolidays(year) {
  const holidays = [];
  
  // Only get from Supabase database
  try {
    const tableName = window.SUPABASE_CONFIG?.TABLES?.HOLIDAYS || 'holidays';
    const { data, error } = { data: [], error: null }; // await supabaseClient
      .from(tableName)
      .select('*')
      .eq('year', year);
    
    if (!error && data && data.length > 0) {
      // Return ONLY holidays from database
      data.forEach(h => {
        holidays.push({
          name: h.name,
          type: h.type,
          date: new Date(h.date),
          dateKey: h.date
        });
      });
      console.log(`Loaded ${holidays.length} holidays from database for year ${year}`);
      return holidays;
    } else {
      console.log(`No holidays found in database for year ${year}`);
      return [];
    }
  } catch (err) {
    console.log('Database error, returning empty holidays:', err);
    return [];
  }
}

// Function to check if a date is a holiday
async function isHoliday(year, month, day) {
  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const holidays = await getNationalHolidays(year);
  return holidays.find(h => h.dateKey === dateKey);
}

// Function to mark holidays on calendar
async function markHolidays(year, month) {
  const holidays = await getNationalHolidays(year);
  const monthHolidays = holidays.filter(h => h.date.getMonth() === month);
  
  console.log(`Marking holidays for ${year}-${month + 1}:`, monthHolidays);
  
  monthHolidays.forEach(holiday => {
    const day = holiday.date.getDate();
    const card = document.querySelector(`.day-card[data-day="${String(day).padStart(2, '0')}"]`);
    
    console.log(`Looking for day ${day}, found card:`, card);
    
    if (card) {
      card.classList.add('holiday');
      if (holiday.type === 'national') {
        card.classList.add('national-holiday');
      }
      console.log(`Added holiday classes to ${holiday.name} on ${day}`);
    }
  });
}

// ============================================
// SPECIAL DAY FUNCTIONS
// ============================================

// Get all special days for a specific year
async function getSpecialDays(year) {
  if (!currentUser) {
    showToast('Please login to use this feature', 'error');
    return [];
  }
  
  // Ensure year is a valid number, fallback to current year if undefined
  const yearNum = parseInt(year) || new Date().getFullYear();
  
  try {
    const tableName = window.SUPABASE_CONFIG?.TABLES?.SPECIAL_DAYS || 'special_days';
    const { data, error } = { data: [], error: null }; // await window.supabaseClient
      .from(tableName)
      .select('*')
      .or(`year.eq.${yearNum},repeat.eq.yes`)
      .eq('user', currentUser.username);
    
    if (error) {
      throw error;
    }
    
    return data || [];
  } catch (error) {
    console.error('Error getting special days:', error);
    showToast('Failed to load special days. Please check your internet connection.', 'error');
    return [];
  }
}

// Get special days for a specific date
async function getSpecialDaysForDate(year, month, day) {
  const allSpecialDays = await getSpecialDays(year);
  return allSpecialDays.filter(sd => {
    if (sd.repeat === 'yes') {
      return parseInt(sd.month) === month && parseInt(sd.day) === day;
    } else {
      return parseInt(sd.year) === year && 
             parseInt(sd.month) === month && 
             parseInt(sd.day) === day;
    }
  });
}

// Save a special day
async function saveSpecialDay(specialDay) {
  if (!currentUser) {
    showToast('Please login to use this feature', 'error');
    return { success: false, error: 'Not authenticated' };
  }
  
  try {
    const tableName = window.SUPABASE_CONFIG?.TABLES?.SPECIAL_DAYS || 'special_days';
    const { data, error } = { data: null, error: null }; // await window.supabaseClient
      .from(tableName)
      .insert({
        ...specialDay,
        id: `special-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        user: currentUser.username,
        created_at: new Date().toISOString()
      })
      .select();
    
    if (error) {
      throw error;
    }
    
    showToast('Special day added successfully!', 'success');
    return data[0];
  } catch (error) {
    console.error('Error saving special day:', error);
    showToast('Failed to save special day. Please check your internet connection.', 'error');
    return null;
  }
}

// Delete a special day
async function deleteSpecialDay(specialDayId) {
  if (!currentUser) {
    showToast('Please login to use this feature', 'error');
    return { success: false, error: 'Not authenticated' };
  }
  
  try {
    const tableName = window.SUPABASE_CONFIG?.TABLES?.SPECIAL_DAYS || 'special_days';
    const { error } = { error: null }; // await window.supabaseClient
      .from(tableName)
      .delete()
      .eq('id', specialDayId)
      .eq('user', currentUser.username);
    
    if (error) {
      throw error;
    }
    
    showToast('Special day deleted', 'success');
    return true;
  } catch (error) {
    console.error('Error deleting special day:', error);
    showToast('Failed to delete special day. Please check your internet connection.', 'error');
    return false;
  }
}

// Export special days
async function exportSpecialDays() {
  try {
    const specialDays = await getSpecialDays(currentYear);
    
    const exportData = {
      year: currentYear,
      user: currentUser || 'anonymous',
      exportDate: new Date().toISOString(),
      specialDays: specialDays.map(sd => ({
        date: sd.date,
        name: sd.name,
        type: sd.type,
        repeat: sd.repeat
      }))
    };
    
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `special_days_${currentYear}.json`;
    link.click();
    
    showToast('Special days exported successfully', 'success');
  } catch (error) {
    console.error('Error exporting special days:', error);
    showToast('Failed to export special days', 'error');
  }
}

// Import special days
function importSpecialDays(file) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const importData = JSON.parse(e.target.result);
      
      if (!importData.specialDays || !Array.isArray(importData.specialDays)) {
        showToast('Invalid file format', 'error');
        return;
      }
      
      let successCount = 0;
      for (const specialDay of importData.specialDays) {
        const result = await saveSpecialDay(specialDay);
        if (result) successCount++;
      }
      
      showToast(`Imported ${successCount} special days`, 'success');
      await renderCalendar(currentYear, currentMonth);
    } catch (error) {
      console.error('Error importing special days:', error);
      showToast('Failed to import special days', 'error');
    }
  };
  reader.readAsText(file);
}

// Show add special day modal
function showAddSpecialDayModal() {
  document.getElementById('addSpecialDayModal').classList.remove('hidden');
  document.getElementById('specialDayDate').value = '';
  document.getElementById('specialDayName').value = '';
  document.getElementById('specialDayType').value = 'birthday';
  document.getElementById('specialDayRepeat').value = 'yes';
}

// Hide add special day modal
function hideAddSpecialDayModal() {
  document.getElementById('addSpecialDayModal').classList.add('hidden');
}

// Save special day from modal
async function saveSpecialDayFromModal() {
  const date = document.getElementById('specialDayDate').value;
  const name = document.getElementById('specialDayName').value.trim();
  const type = document.getElementById('specialDayType').value;
  const repeat = document.getElementById('specialDayRepeat').value;
  
  if (!date || !name) {
    showToast('Please fill in all required fields', 'error');
    return;
  }
  
  const specialDay = {
    date: date,
    name: name,
    type: type,
    repeat: repeat,
    year: new Date(date).getFullYear(),
    month: new Date(date).getMonth(),
    day: new Date(date).getDate()
  };
  
  await saveSpecialDay(specialDay);
  hideAddSpecialDayModal();
  await renderCalendar(currentYear, currentMonth);
}

// ============================================
// HISTORY & TRASH FUNCTIONS
// ============================================

// Log activity to history
async function logActivity(action, postTitle, postId, details = {}) {
  try {
    console.log('📝 Logging activity:', action, postTitle);
    
    const tableName = window.SUPABASE_CONFIG?.TABLES?.HISTORY || 'history_log';
    console.log('📊 Using table:', tableName);
    
    const record = {
      id: `hist-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      action: action,
      post_title: postTitle || 'Untitled',
      post_id: postId,
      user: currentUser || 'anonymous',
      details: JSON.stringify(details),
      created_at: new Date().toISOString()
    };
    
    console.log('📋 Record to insert:', record);
    
    const { data, error } = { data: [], error: null }; // await supabaseClient
      .from(tableName)
      .insert(record)
      .select();
    
    if (error) {
      console.error('❌ Failed to log activity:', error);
      showToast('Gagal mencatat aktivitas: ' + error.message, 'error');
    } else {
      console.log('✅ Activity logged successfully:', data);
    }
  } catch (err) {
    console.error('❌ Log activity error:', err);
    showToast('Error log activity: ' + err.message, 'error');
  }
}

// Move post to trash (soft delete)
async function moveToTrash(post) {
  try {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30); // 30 days retention
    
    const trashRecord = {
      id: `trash-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      original_id: post.id,
      date_key: post.dateKey,
      title: post.title,
      content: post.content,
      loved_by: post.lovedBy,
      created_at: post.createdAt,
      deleted_at: new Date().toISOString(),
      deleted_by: currentUser || 'anonymous',
      expires_at: expiresAt.toISOString()
    };
    
    // Insert to trash
    const { error: trashError } = { error: null }; // await supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.TRASH || 'trash')
      .insert(trashRecord);
    
    if (trashError) throw trashError;
    
    // Delete from moments
    const { error: deleteError } = { error: null }; // await supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.MOMENTS)
      .delete()
      .eq('id', post.id);
    
    if (deleteError) throw deleteError;
    
    // Log activity
    await logActivity('deleted', post.title, post.id, { expires_at: trashRecord.expires_at });
    
    return { success: true };
  } catch (err) {
    console.error('Move to trash error:', err);
    throw err;
  }
}

// Restore post from trash
async function restoreFromTrash(trashItem) {
  try {
    // Restore to moments
    const restoredPost = {
      id: trashItem.original_id,
      date_key: trashItem.date_key,
      title: trashItem.title,
      content: trashItem.content,
      loved_by: trashItem.loved_by,
      created_at: trashItem.created_at,
      updated_at: new Date().toISOString(),
      pinned: false
    };
    
    const { error: restoreError } = { error: null }; // await supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.MOMENTS)
      .upsert(restoredPost);
    
    if (restoreError) throw restoreError;
    
    // Delete from trash
    const { error: deleteError } = { error: null }; // await supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.TRASH || 'trash')
      .delete()
      .eq('id', trashItem.id);
    
    if (deleteError) throw deleteError;
    
    // Log activity
    await logActivity('restored', trashItem.title, trashItem.original_id);
    
    return { success: true };
  } catch (err) {
    console.error('Restore from trash error:', err);
    throw err;
  }
}

// Permanently delete from trash
async function permanentDelete(trashItem) {
  try {
    // Delete images from storage
    const imageUrls = extractImageUrls(trashItem.content);
    if (imageUrls.length > 0) {
      await deleteImagesFromStorage(imageUrls);
    }
    
    // Delete from trash
    const { error } = { error: null }; // await supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.TRASH || 'trash')
      .delete()
      .eq('id', trashItem.id);
    
    if (error) throw error;
    
    return { success: true };
  } catch (err) {
    console.error('Permanent delete error:', err);
    throw err;
  }
}

// Clean up expired trash items
async function cleanupExpiredTrash() {
  try {
    const now = new Date().toISOString();
    
    // Get expired items
    const { data: expiredItems, error: fetchError } = { data: [], error: null }; // await supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.TRASH || 'trash')
      .select('*')
      .lt('expires_at', now);
    
    if (fetchError) throw fetchError;
    
    if (expiredItems && expiredItems.length > 0) {
      for (const item of expiredItems) {
        await permanentDelete(item);
      }
      console.log(`Cleaned up ${expiredItems.length} expired trash items`);
    }
  } catch (err) {
    console.error('Cleanup expired trash error:', err);
  }
}

// Load history log
async function loadHistory(filter = 'all') {
  try {
    let query // = supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.HISTORY || 'history_log')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    
    if (filter !== 'all') {
      query = query.eq('action', filter);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    
    // Filter out invalid items (like login sessions)
    const validItems = (data || []).filter(item => 
      item && 
      typeof item === 'object' && 
      item.action && 
      ['created', 'edited', 'deleted', 'restored'].includes(item.action)
    );
    
    return validItems;
  } catch (err) {
    console.error('Load history error:', err);
    return [];
  }
}

// Load trash items
async function loadTrash() {
  try {
    const { data, error } = { data: [], error: null }; // await supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.TRASH || 'trash')
      .select('*')
      .order('deleted_at', { ascending: false });
    
    if (error) throw error;
    
    return data || [];
  } catch (err) {
    console.error('Load trash error:', err);
    return [];
  }
}

// Render history list
function renderHistoryList(historyItems) {
  const historyList = document.getElementById('activityList');
  if (!historyList) return;
  
  if (!historyItems || historyItems.length === 0) {
    historyList.innerHTML = `
      <div class="history-empty">
        <div class="history-empty-icon">📋</div>
        <p>No activities yet</p>
      </div>
    `;
    return;
  }
  
  const actionIcons = {
    'created': '✨',
    'edited': '✏️',
    'deleted': '🗑️',
    'restored': '♻️'
  };
  
  const actionLabels = {
    'created': 'Created',
    'edited': 'Edited',
    'deleted': 'Deleted',
    'restored': 'Restored'
  };
  
  historyList.innerHTML = historyItems.map(item => {
    // Skip if item is not a valid history object
    if (!item || typeof item !== 'object' || !item.action) {
      console.warn('Invalid history item:', item);
      return '';
    }
    
    // Parse additional_data if it's a string
    let additionalData = {};
    if (item.additional_data && typeof item.additional_data === 'string') {
      try {
        additionalData = JSON.parse(item.additional_data);
      } catch (e) {
        console.warn('Failed to parse additional_data:', e);
      }
    } else if (item.additional_data && typeof item.additional_data === 'object') {
      additionalData = item.additional_data;
    }
    
    // Parse user field - it might be a JSON string
    let userDisplay = 'Unknown';
    if (item.user) {
      if (typeof item.user === 'string') {
        // Check if it's a JSON string
        if (item.user.startsWith('{')) {
          try {
            const userObj = JSON.parse(item.user);
            userDisplay = userObj.username || userObj.user || 'Unknown';
          } catch (e) {
            userDisplay = item.user; // If not JSON, use as is
          }
        } else {
          userDisplay = item.user; // Regular string
        }
      } else if (typeof item.user === 'object') {
        userDisplay = item.user.username || item.user.user || 'Unknown';
      }
    } else if (additionalData.username) {
      userDisplay = additionalData.username;
    }
    
    const date = new Date(item.created_at);
    const timeStr = `${date.getDate()} ${monthNames[date.getMonth()]} ${date.getFullYear()}, ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
    
    return `
      <div class="history-item">
        <div class="history-item-icon ${item.action}">
          ${actionIcons[item.action] || '📝'}
        </div>
        <div class="history-item-content">
          <div class="history-item-title">${item.post_title || additionalData.post_title || 'Untitled'}</div>
          <div class="history-item-meta">
            <span class="history-item-action">${actionLabels[item.action] || item.action}</span>
            <span>•</span>
            <span class="history-item-date">${timeStr}</span>
            <span>•</span>
            <span class="history-item-user">by ${userDisplay}</span>
          </div>
        </div>
        <div class="history-item-actions">
          <button class="history-view-btn" onclick="viewActivityItem('${item.id}')"><i class="fas fa-eye"></i> View</button>
        </div>
      </div>
    `;
  }).join('');
}

// Render trash list
function renderTrashList(trashItems) {
  const trashList = document.getElementById('trashList');
  if (!trashList) return;
  
  if (!trashItems || trashItems.length === 0) {
    trashList.innerHTML = `
      <div class="trash-empty">
        <div class="trash-empty-icon"><i class="fas fa-trash"></i></div>
        <p>Trash kosong</p>
      </div>
    `;
    return;
  }
  
  trashList.innerHTML = trashItems.map(item => {
    const deletedDate = new Date(item.deleted_at);
    const expiresDate = new Date(item.expires_at);
    const deletedStr = `${deletedDate.getDate()} ${monthNames[deletedDate.getMonth()]} ${deletedDate.getFullYear()}`;
    
    // Parse deleted_by field - it might be a JSON string
    let deletedByDisplay = 'Unknown';
    if (item.deleted_by) {
      if (typeof item.deleted_by === 'string') {
        // Check if it's a JSON string
        if (item.deleted_by.startsWith('{')) {
          try {
            const userObj = JSON.parse(item.deleted_by);
            deletedByDisplay = userObj.username || userObj.user || 'Unknown';
          } catch (e) {
            deletedByDisplay = item.deleted_by; // If not JSON, use as is
          }
        } else {
          deletedByDisplay = item.deleted_by; // Regular string
        }
      } else if (typeof item.deleted_by === 'object') {
        deletedByDisplay = item.deleted_by.username || item.deleted_by.user || 'Unknown';
      }
    }
    
    // Calculate days remaining
    const now = new Date();
    const daysRemaining = Math.ceil((expiresDate - now) / (1000 * 60 * 60 * 24));
    
    return `
      <div class="trash-item" data-trash-id="${item.id}">
        <div class="trash-item-icon"><i class="fas fa-trash"></i></div>
        <div class="trash-item-content">
          <div class="trash-item-title">${item.title || 'Untitled'}</div>
          <div class="trash-item-meta">
            Deleted by ${deletedByDisplay} on ${deletedStr}
          </div>
          <div class="trash-item-expires">
            ⏰ Permanently deleted in ${daysRemaining} days
          </div>
        </div>
        <div class="trash-item-actions">
          <button class="trash-view-btn" onclick="viewTrashItem('${item.id}')"><i class="fas fa-eye"></i> View</button>
          <button class="trash-restore-btn" onclick="restoreTrashItem('${item.id}')"><i class="fas fa-recycle"></i> Restore</button>
          <button class="trash-delete-btn" onclick="deleteTrashItem('${item.id}')"><i class="fas fa-trash"></i> Delete</button>
        </div>
      </div>
    `;
  }).join('');
}

// Initialize history modal - Moved to initAdminDropdown

// Tab switching for history modal
document.addEventListener('DOMContentLoaded', () => {
  // Initialize history variables
  window.currentHistoryFilter = 'all';
  window.currentHistoryTab = 'activity';
  
  const activityTab = document.getElementById('activityTab');
  const trashTab = document.getElementById('trashTab');
  
  if (activityTab) {
    activityTab.addEventListener('click', () => switchHistoryTab('activity'));
  }
  
  if (trashTab) {
    trashTab.addEventListener('click', () => switchHistoryTab('trash'));
  }
  
  // Filter buttons
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      window.currentHistoryFilter = btn.dataset.filter;
      
      if (window.currentHistoryTab === 'activity') {
        const history = await loadHistory(window.currentHistoryFilter);
        renderHistoryList(history);
      }
    });
  });
});

// Switch history tab
async function switchHistoryTab(tab) {
  const activityTab = document.getElementById('activityTab');
  const trashTab = document.getElementById('trashTab');
  const activityPanel = document.getElementById('activityPanel');
  const trashPanel = document.getElementById('trashPanel');
  
  window.currentHistoryTab = tab;
  
  if (tab === 'activity') {
    activityTab?.classList.add('active');
    trashTab?.classList.remove('active');
    activityPanel?.classList.remove('hidden');
    trashPanel?.classList.add('hidden');
    
    const history = await loadHistory(window.currentHistoryFilter || 'all');
    renderHistoryList(history);
  } else {
    activityTab?.classList.remove('active');
    trashTab?.classList.add('active');
    activityPanel?.classList.add('hidden');
    trashPanel?.classList.remove('hidden');
    
    const trash = await loadTrash();
    renderTrashList(trash);
  }
}

// Restore trash item (global function for onclick)
window.restoreTrashItem = async function(trashId) {
  showConfirmModal('Restore Moment?', 'The moment will be restored to the calendar. Continue?', async (confirmed) => {
    if (!confirmed) return;
    
    try {
      const { data, error } = { data: [], error: null }; // await supabaseClient
        .from(window.SUPABASE_CONFIG.TABLES.TRASH || 'trash')
        .select('*')
        .eq('id', trashId)
        .single();
      
      if (error) throw error;
      
      if (data) {
        await restoreFromTrash(data);
        showToast('Moment restored successfully!', 'success');
        
        // Refresh trash list
        const trash = await loadTrash();
        renderTrashList(trash);
        
        // Refresh calendar
        await markDaysWithMoments(currentYear, currentMonth);
        await populateEventSidebar(); // Update event list after restoring from trash
      }
    } catch (err) {
      showToast('Gagal memulihkan: ' + err.message, 'error');
    }
  }, '<i class="fas fa-recycle"></i> Pulihkan');
};

// View trash item content (global function for onclick)
window.viewTrashItem = async function(trashId) {
  try {
    const { data, error } = { data: [], error: null }; // await supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.TRASH || 'trash')
      .select('*')
      .eq('id', trashId)
      .single();
    
    if (error) throw error;
    
    if (data) {
      // Create view modal for trashed item
      let viewModal = document.getElementById('trashViewModal');
      if (!viewModal) {
        viewModal = document.createElement('div');
        viewModal.id = 'trashViewModal';
        viewModal.className = 'modal hidden';
        viewModal.innerHTML = `
          <div class="modal-content">
            <div class="modal-header">
              <h3><i class="fas fa-trash"></i> Deleted Item</h3>
              <button type="button" class="close-btn" onclick="closeTrashViewModal()">✕</button>
            </div>
            <div class="modal-meta" style="background: #fff0f5; padding: 8px 16px; border-bottom: 1px solid #ffb8d4; color: #b17093; font-size: 12px; margin-top: 8px;">
              <span id="trashViewMeta"></span>
            </div>
            <div class="modal-body" id="trashViewBody">
            </div>
          </div>
        `;
        document.body.appendChild(viewModal);
        
        viewModal.addEventListener('click', (e) => {
          if (e.target === viewModal) closeTrashViewModal();
        });
      }
      
      const deletedDate = new Date(data.deleted_at);
      const deletedStr = `${deletedDate.getDate()} ${monthNames[deletedDate.getMonth()]} ${deletedDate.getFullYear()}, ${String(deletedDate.getHours()).padStart(2,'0')}:${String(deletedDate.getMinutes()).padStart(2,'0')}`;
      
      const metaEl = document.getElementById('trashViewMeta');
      const bodyEl = document.getElementById('trashViewBody');
      
      metaEl.innerHTML = `deleted: ${deletedStr} · by ${data.deleted_by}${data.loved_by ? ' · Loved by ' + data.loved_by : ''}`;
      
      bodyEl.innerHTML = `
        <div style="margin-bottom: 16px;">
          <h4 style="color: #4a1f3b; margin: 0 0 8px 0;">${data.title || 'Untitled'}</h4>
        </div>
        <div class="post-detail-content" style="font-size: 14px; line-height: 1.6; color: #5a2341;">
          ${data.content || '<em style="color: #999;">No content</em>'}
        </div>
      `;
      
      viewModal.classList.remove('hidden');
    }
  } catch (err) {
    showToast('Gagal melihat item: ' + err.message, 'error');
  }
};

window.closeTrashViewModal = function() {
  const viewModal = document.getElementById('trashViewModal');
  if (viewModal) {
    viewModal.classList.add('hidden');
  }
};

// View activity item details (global function for onclick)
window.viewActivityItem = async function(activityId) {
  try {
    const { data, error } = { data: [], error: null }; // await supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.HISTORY || 'history_log')
      .select('*')
      .eq('id', activityId)
      .single();
    
    if (error) throw error;
    
    if (data) {
      // Create view modal for activity item
      let viewModal = document.getElementById('activityViewModal');
      if (!viewModal) {
        viewModal = document.createElement('div');
        viewModal.id = 'activityViewModal';
        viewModal.className = 'modal hidden';
        viewModal.innerHTML = `
          <div class="modal-content">
            <div class="modal-header">
              <h3>📋 Activity Details</h3>
              <button type="button" class="close-btn" onclick="closeActivityViewModal()">✕</button>
            </div>
            <div class="modal-meta" style="background: #fff0f5; padding: 8px 16px; border-bottom: 1px solid #ffb8d4; color: #b17093; font-size: 12px; margin-top: 8px;">
              <span id="activityViewMeta"></span>
            </div>
            <div class="modal-body" id="activityViewBody">
            </div>
          </div>
        `;
        document.body.appendChild(viewModal);
        
        viewModal.addEventListener('click', (e) => {
          if (e.target === viewModal) closeActivityViewModal();
        });
      }
      
      const actionLabels = {
        'created': 'Created',
        'edited': 'Edited',
        'deleted': 'Deleted',
        'restored': 'Restored'
      };
      
      const actionIcons = {
        'created': '✨',
        'edited': '<i class="fas fa-edit"></i>',
        'deleted': '<i class="fas fa-trash"></i>',
        'restored': '<i class="fas fa-recycle"></i>'
      };
      
      const date = new Date(data.created_at);
      const dateStr = `${date.getDate()} ${monthNames[date.getMonth()]} ${date.getFullYear()}, ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
      
      const titleEl = viewModal.querySelector('.modal-header h3');
      const metaEl = document.getElementById('activityViewMeta');
      const bodyEl = document.getElementById('activityViewBody');
      
      titleEl.textContent = data.post_title || 'Untitled';
      metaEl.innerHTML = `${actionIcons[data.action] || '📝'} ${actionLabels[data.action] || data.action} · ${dateStr} · by ${data.user}`;
      
      // Fetch post content from moments or trash
      let postContent = '';
      let lovedBy = '';
      
      // Try to find in moments first
      const { data: momentData, error: momentError } = { data: null, error: null }; // await supabaseClient
        .from(window.SUPABASE_CONFIG.TABLES.MOMENTS)
        .select('content, loved_by')
        .eq('id', data.post_id)
        .single();
      
      if (!momentError && momentData) {
        postContent = momentData.content;
        lovedBy = momentData.loved_by;
      } else {
        // Try to find in trash
        const { data: trashData, error: trashError } = { data: null, error: null }; // await supabaseClient
          .from(window.SUPABASE_CONFIG.TABLES.TRASH || 'trash')
          .select('content, loved_by')
          .eq('original_id', data.post_id)
          .single();
        
        if (!trashError && trashData) {
          postContent = trashData.content;
          lovedBy = trashData.loved_by;
        }
      }
      
      // Parse details if any
      let detailsHtml = '';
      if (data.details) {
        try {
          const details = JSON.parse(data.details);
          if (Object.keys(details).length > 0) {
            detailsHtml = `
              <div style="margin-top: 16px; padding: 12px; background: rgba(255,240,246,0.8); border-radius: 8px; border: 1px solid rgba(255,200,220,0.4);">
                <h5 style="margin: 0 0 8px 0; color: #6a264a; font-size: 12px;">Details:</h5>
                <pre style="margin: 0; font-size: 11px; color: #7b345b; white-space: pre-wrap; word-break: break-word;">${JSON.stringify(details, null, 2)}</pre>
              </div>
            `;
          }
        } catch (e) {
          // Invalid JSON, ignore
        }
      }
      
      bodyEl.innerHTML = `
        <div style="background: #ffffff; border-radius: 8px; padding: 16px;">
          <div class="post-detail-content" style="font-size: 14px; line-height: 1.6; color: #5a2341;">
            ${postContent || '<em style="color: #999;">Content not available (may have been permanently deleted)</em>'}
          </div>
        </div>
      `;
      
      viewModal.classList.remove('hidden');
    }
  } catch (err) {
    showToast('Gagal melihat aktivitas: ' + err.message, 'error');
  }
};

window.closeActivityViewModal = function() {
  const viewModal = document.getElementById('activityViewModal');
  if (viewModal) {
    viewModal.classList.add('hidden');
  }
};

// Delete trash item permanently (global function for onclick)
window.deleteTrashItem = async function(trashId) {
  showConfirmModal('Delete Permanently?', 'This moment will be permanently deleted and cannot be recovered. Continue?', async (confirmed) => {
    if (!confirmed) return;
    
    try {
      const { data, error } = { data: [], error: null }; // await supabaseClient
        .from(window.SUPABASE_CONFIG.TABLES.TRASH || 'trash')
        .select('*')
        .eq('id', trashId)
        .single();
      
      if (error) throw error;
      
      if (data) {
        await permanentDelete(data);
        showToast('Moment permanently deleted', 'success');
        
        // Refresh trash list
        const trash = await loadTrash();
        renderTrashList(trash);
      }
    } catch (err) {
      showToast('Failed to delete: ' + err.message, 'error');
    }
  }, '<i class="fas fa-trash"></i> Delete Permanently');
};

// ============================================
// EVENT NOTIFICATIONS SYSTEM
// ============================================

// Notification state management - per user
let notificationState = {
  readIds: new Set(),
  dismissedIds: new Set(),
  lastViewed: null
};

// Get user-specific storage key
function getNotificationStorageKey() {
  const username = currentUser || 'anonymous';
  return `notificationState_${username}`;
}

// Load notification state from localStorage (user-specific)
function loadNotificationState() {
  try {
    const storageKey = getNotificationStorageKey();
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      notificationState.readIds = new Set(parsed.readIds || []);
      notificationState.dismissedIds = new Set(parsed.dismissedIds || []);
      notificationState.lastViewed = parsed.lastViewed;
    } else {
      // Reset state if no saved data for this user
      notificationState = {
        readIds: new Set(),
        dismissedIds: new Set(),
        lastViewed: null
      };
    }
  } catch (e) {
    console.error('Error loading notification state:', e);
  }
}

// Save notification state to localStorage (user-specific)
function saveNotificationState() {
  try {
    const storageKey = getNotificationStorageKey();
    const toSave = {
      readIds: Array.from(notificationState.readIds),
      dismissedIds: Array.from(notificationState.dismissedIds),
      lastViewed: notificationState.lastViewed
    };
    localStorage.setItem(storageKey, JSON.stringify(toSave));
  } catch (e) {
    console.error('Error saving notification state:', e);
  }
}

// Mark all current notifications as read
function markAllNotificationsAsRead() {
  const events = getUpcomingEvents();
  events.forEach(event => {
    const eventId = `${event.type}-${event.date.toISOString().split('T')[0]}`;
    notificationState.readIds.add(eventId);
  });
  notificationState.lastViewed = new Date().toISOString();
  saveNotificationState();
  updateNotificationBadge();
}

// Get unread notification count
function getUnreadNotificationCount() {
  const events = getUpcomingEvents();
  let unreadCount = 0;
  
  events.forEach(event => {
    const eventId = `${event.type}-${event.date.toISOString().split('T')[0]}`;
    if (!notificationState.dismissedIds.has(eventId) && !notificationState.readIds.has(eventId)) {
      unreadCount++;
    }
  });
  
  return unreadCount;
}

// Update notification badge on toggle button
function updateNotificationBadge() {
  const badge = document.getElementById('notificationBadge');
  const count = getUnreadNotificationCount();
  
  if (badge) {
    // Immediate update without delay
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : count;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
      badge.textContent = '0';
    }
  }
}

async function getMonthEvents() {
  const events = [];
  const firstDay = new Date(currentYear, currentMonth, 1);
  const lastDay = new Date(currentYear, currentMonth + 1, 0);
  
  try {
    // Get special days from Supabase or localStorage
    const specialDays = await getSpecialDays(currentYear);
    
    // Filter special days for current month
    const monthSpecialDays = specialDays.filter(sd => {
      const sdDate = new Date(sd.date);
      return sdDate.getMonth() === currentMonth;
    });
    
    // Convert special days to event items
    monthSpecialDays.forEach(specialDay => {
      const eventDate = new Date(specialDay.date + 'T12:00:00');
      let icon = '⭐';
      
      if (specialDay.type === 'birthday') {
        icon = '<i class="fas fa-birthday-cake"></i>';
      } else if (specialDay.type === 'anniversary') {
        icon = '💑';
      } else if (specialDay.type === 'personal') {
        icon = '🌟';
      }
      
      events.push({
        type: 'special-day',
        title: specialDay.name,
        date: eventDate,
        daysLeft: 0,
        icon: icon,
        urgent: false,
        specialDayType: specialDay.type
      });
    });
  } catch (error) {
    console.error('Error getting special days for event list:', error);
  }
  
  // Sort by date
  return events.sort((a, b) => a.date - b.date);
}

async function getMonthPosts() {
  const posts = [];
  const firstDay = new Date(currentYear, currentMonth, 1);
  const lastDay = new Date(currentYear, currentMonth + 1, 0);
  const mm = String(currentMonth + 1).padStart(2, "0");
  
  try {
    // Try to get data from Supabase first
    const { data: supabasePosts, error } = // await supabaseClient
      .from(window.SUPABASE_CONFIG.TABLES.MOMENTS)
      .select("*")
      .gte("date_key", `${currentYear}-${mm}-01`)
      .lte("date_key", `${currentYear}-${mm}-31`)
      .order("created_at", { ascending: true });
    
    if (!error && supabasePosts) {
      supabasePosts.forEach(post => {
        posts.push({
          type: 'post',
          title: post.title || 'Untitled',
          date: new Date(post.date_key + 'T12:00:00'), // Use noon to avoid timezone issues
          content: post.content || '',
          lovedBy: post.loved_by || '',
          icon: '<i class="fas fa-heart"></i>',
          pinned: post.pinned || false,
          createdAt: post.created_at,
          dateKey: post.date_key // Keep original dateKey for reference
        });
      });
      
      // Also save to localStorage for offline access
      supabasePosts.forEach(post => {
        const dateKey = post.date_key;
        const existingPosts = offlineStorage.getPosts(dateKey);
        const postObj = {
          id: post.id,
          dateKey: post.date_key,
          title: post.title,
          content: post.content,
          lovedBy: post.loved_by,
          createdAt: post.created_at,
          updatedAt: post.updated_at,
          pinned: post.pinned || false,
          editedBy: post.edited_by,
          editedAt: post.edited_at
        };
        
        const existingIndex = existingPosts.findIndex(p => p.id === post.id);
        if (existingIndex >= 0) {
          existingPosts[existingIndex] = postObj;
        } else {
          existingPosts.push(postObj);
        }
        
        offlineStorage.savePosts(dateKey, existingPosts);
      });
      
      return posts;
    }
  } catch (err) {
    console.warn("Failed to load posts from Supabase, using offline data:", err);
  }
  
  // Fall back to offline data
  const allDates = offlineStorage.getAllDates();
  
  // Check each date if it's in the current month
  allDates.forEach(dateKey => {
    const [year, month] = dateKey.split('-').map(Number);
    if (year === currentYear && month === currentMonth + 1) {
      const datePosts = offlineStorage.getPosts(dateKey);
      datePosts.forEach(post => {
        posts.push({
          type: 'post',
          id: post.id, // Include the post ID
          title: post.title || 'Untitled',
          date: new Date(post.dateKey + 'T12:00:00'), // Use noon to avoid timezone issues
          content: post.content || '',
          lovedBy: post.lovedBy || '',
          icon: '<i class="fas fa-heart"></i>',
          pinned: post.pinned || false,
          createdAt: post.createdAt,
          dateKey: post.dateKey // Keep original dateKey for reference
        });
      });
    }
  });
  
  return posts.sort((a, b) => a.date - b.date);
}

function getUpcomingEvents() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const events = [];
  
  // Anniversary: October 19 every year starting 2025
  let anniversaryDate = new Date(currentYear, 9, 19, 12, 0, 0); // Month is 0-indexed
  if (anniversaryDate < now) {
    anniversaryDate.setFullYear(currentYear + 1);
  }
  const daysToAnniversary = Math.ceil((anniversaryDate - now) / (1000 * 60 * 60 * 24));
  
  if (daysToAnniversary <= 10 && anniversaryDate.getFullYear() >= ANNIVERSARY_CONFIG.startYear) {
    const yearNumber = anniversaryDate.getFullYear() - ANNIVERSARY_CONFIG.startYear;
    if (yearNumber === 0) {
      events.push({
        type: 'anniversary',
        title: 'Anniversary Zero',
        date: anniversaryDate,
        daysLeft: daysToAnniversary,
        icon: daysToAnniversary === 0 ? '<i class="fas fa-gift-heart"></i>' : '<i class="fas fa-heart"></i>',
        urgent: daysToAnniversary <= 3
      });
    } else {
      const ordinal = getOrdinal(yearNumber);
      events.push({
        type: 'anniversary',
        title: `${ordinal} Anniversary`,
        date: anniversaryDate,
        daysLeft: daysToAnniversary,
        icon: daysToAnniversary === 0 ? '<i class="fas fa-gift-heart"></i>' : '<i class="fas fa-heart"></i>',
        urgent: daysToAnniversary <= 3
      });
    }
  }
  
  // Mensiversary: 19th of every month
  const currentMonth = now.getMonth();
  const currentDay = now.getDate();
  
  let mensiversaryMonth = currentMonth;
  let mensiversaryYear = currentYear;
  
  if (currentDay > 19) {
    mensiversaryMonth++;
    if (mensiversaryMonth > 11) {
      mensiversaryMonth = 0;
      mensiversaryYear++;
    }
  }
  
  const mensiversaryDate = new Date(mensiversaryYear, mensiversaryMonth, 19);
  const daysToMensiversary = Math.ceil((mensiversaryDate - now) / (1000 * 60 * 60 * 24));
  
  if (daysToMensiversary <= 10 && daysToMensiversary > 0) {
    const monthNumber = Math.floor((mensiversaryYear - 2024) * 12 + mensiversaryMonth - 9);
    events.push({
      type: 'mensiversary',
      title: `${monthNumber} Month Mensiversary`,
      date: mensiversaryDate,
      daysLeft: daysToMensiversary,
      icon: daysToMensiversary === 0 ? '<i class="fas fa-heart"></i>' : '<i class="fas fa-heart"></i>',
      urgent: daysToMensiversary <= 3
    });
  }
  
  // Special Date 1: December 5 (starting 2005)
  const dec5Date = new Date(currentYear, 11, 5);
  if (dec5Date < now) {
    dec5Date.setFullYear(currentYear + 1);
  }
  const daysToDec5 = Math.ceil((dec5Date - now) / (1000 * 60 * 60 * 24));
  
  if (daysToDec5 <= 10) {
    const yearNumber = dec5Date.getFullYear() - 2005 + 1;
    events.push({
      type: 'special',
      title: `December 5th (${yearNumber} years)`,
      date: dec5Date,
      daysLeft: daysToDec5,
      icon: daysToDec5 === 0 ? '<i class="fas fa-gift"></i>' : '<i class="fas fa-gift"></i>',
      urgent: daysToDec5 <= 3
    });
  }
  
  // Sort by days left (closest first)
  return events.sort((a, b) => a.daysLeft - b.daysLeft);
}

async function populateEventSidebar() {
  const eventList = document.getElementById('eventList');
  if (!eventList) return;
  
  // Skip updating if flag is set (during navigation from event click)
  if (window._skipSidebarUpdate) {
    return;
  }
  
  // Get all events and posts for current month
  const events = await getMonthEvents();
  const posts = await getMonthPosts();
  const holidays = await getNationalHolidays(currentYear);
  const monthHolidays = holidays.filter(h => h.date.getMonth() === currentMonth);
  
  // Convert holidays to event items
  const holidayItems = monthHolidays.map(holiday => ({
    type: 'holiday',
    title: holiday.name,
    date: holiday.date,
    dateKey: holiday.dateKey,
    icon: '<i class="fas fa-flag"></i>',
    holidayType: holiday.type
  }));
  
  // Combine events, posts, and holidays
  const allItems = [...events, ...posts, ...holidayItems];
  
  if (allItems.length === 0) {
    eventList.innerHTML = `
      <div class="no-events">
        <p>No events this month</p>
      </div>
    `;
    return;
  }
  
  // Group by date
  const groupedItems = {};
  allItems.forEach(item => {
    // Use dateKey if available (for posts), otherwise use date
    const dateKey = item.dateKey || item.date.toISOString().split('T')[0];
    if (!groupedItems[dateKey]) {
      groupedItems[dateKey] = [];
    }
    groupedItems[dateKey].push(item);
  });
  
  // Render grouped items
  let html = '';
  Object.keys(groupedItems).sort().forEach(dateKey => {
    const items = groupedItems[dateKey];
    const date = new Date(dateKey + 'T12:00:00'); // Use noon to avoid timezone issues
    const dateStr = date.toLocaleDateString('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
    
    html += `
      <div class="event-date-group">
        <div class="event-date-header">${dateStr}</div>
        ${items.map(item => {
          if (item.type === 'post') {
            // Handle lovedBy - ensure it's a string
            let lovedByText = '';
            if (item.lovedBy) {
              if (typeof item.lovedBy === 'string') {
                lovedByText = item.lovedBy;
              } else if (typeof item.lovedBy === 'object' && item.lovedBy.username) {
                lovedByText = item.lovedBy.username;
              } else {
                lovedByText = String(item.lovedBy);
              }
            }
            
            return `
              <div class="event-item post" data-date="${item.date.toISOString()}" data-post-id="${item.id || ''}" data-date-key="${item.dateKey}" data-title="${item.title.replace(/"/g, '&quot;')}">
                <div class="event-item-title">${item.icon} ${truncateText(item.title)}</div>
                ${lovedByText ? `<div class="event-item-loved"><i class="fas fa-heart"></i> ${lovedByText}</div>` : ''}
              </div>
            `;
          } else {
            let eventClass;
            if (item.type === 'holiday') {
              eventClass = item.holidayType === 'national' || item.holidayType === 'religious' ? 'national-holiday' : 'holiday';
            } else if (item.type === 'special-day') {
              eventClass = 'special-day';
            } else {
              eventClass = 'newyear';
            }
            return `
              <div class="event-item ${eventClass}" data-date="${item.date.toISOString()}">
                <div class="event-item-title">${item.icon} ${item.title}</div>
              </div>
            `;
          }
        }).join('')}
      </div>
    `;
  });
  
  eventList.innerHTML = html;
  
  // Add click handler using event delegation
  if (eventList._eventClickHandler) {
    eventList.removeEventListener('click', eventList._eventClickHandler);
  }
  
  eventList._eventClickHandler = async (e) => {
    const eventItem = e.target.closest('.event-item');
    if (!eventItem) return;
    
    // Check if this is a post
    if (eventItem.classList.contains('post')) {
      e.preventDefault();
      e.stopPropagation();
      
      const postId = eventItem.dataset.postId;
      const dateKey = eventItem.dataset.dateKey;
      const title = eventItem.dataset.title;
      
      // Load posts directly from storage
      const posts = offlineStorage.getPosts(dateKey);
      let post = null;
      
      // Try to find by ID first
      if (postId) {
        post = posts.find(p => p.id === postId);
      }
      
      // If not found by ID, try by title
      if (!post && title) {
        post = posts.find(p => p.title === title);
      }
      
      if (post) {
        openPostDetailModal(post);
      }
    } else {
      // Set flag to prevent sidebar from repopulating during navigation
      window._skipSidebarUpdate = true;
      
      // For non-post events, navigate to the date as before
      const date = new Date(eventItem.dataset.date);
      const year = date.getFullYear();
      const month = date.getMonth();
      
      currentMonth = month;
      currentYear = year;
      await renderCalendar(currentYear, currentMonth);
      
      setTimeout(() => {
        window._skipSidebarUpdate = false;
      }, 100);
    }
  };
  
  eventList.addEventListener('click', eventList._eventClickHandler);
}

function formatCountdown(days) {
  if (days === 0) return '<i class="fas fa-gift"></i> The Day!';
  if (days === 1) return '⏰ Tomorrow!';
  if (days === 2) return '📅 2 days left';
  if (days === 3) return '🔔 3 days left';
  if (days === 5) return '⏳ 5 days left';
  if (days === 10) return '📆 10 days left';
  return `${days} days left`;
}

function renderNotifications() {
  const notificationList = document.getElementById('notificationList');
  const eventNotifications = document.getElementById('eventNotifications');
  
  if (!notificationList || !eventNotifications) return;
  
  const events = getUpcomingEvents();
  
  // Filter out dismissed notifications
  const visibleEvents = events.filter(event => {
    const eventId = `${event.type}-${event.date.toISOString().split('T')[0]}`;
    return !notificationState.dismissedIds.has(eventId);
  });
  
  if (visibleEvents.length === 0) {
    notificationList.innerHTML = `
      <div class="notification-empty">
        <div class="notification-empty-icon">📅</div>
        <p>No upcoming events in the next 10 days</p>
      </div>
    `;
    return;
  }
  
  notificationList.innerHTML = visibleEvents.map(event => {
    const eventId = `${event.type}-${event.date.toISOString().split('T')[0]}`;
    const isRead = notificationState.readIds.has(eventId);
    const countdownClass = event.daysLeft === 0 ? 'the-day' : (event.urgent ? 'urgent' : '');
    const itemClass = `${event.daysLeft === 0 ? 'the-day' : (event.urgent ? 'urgent' : '')} ${isRead ? 'read' : 'unread'}`;
    
    return `
      <div class="notification-item ${itemClass}" data-event-id="${eventId}">
        <div class="notification-status-indicator ${isRead ? 'read' : 'unread'}"></div>
        <div class="notification-icon">${event.icon}</div>
        <div class="notification-content">
          <div class="notification-title">${event.title}</div>
          <div class="notification-countdown ${countdownClass}">${formatCountdown(event.daysLeft)}</div>
          <div class="notification-date">${event.date.toLocaleDateString('en-US', { 
            weekday: 'long', 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric' 
          })}</div>
        </div>
        <button class="notification-close-btn" data-dismiss-id="${eventId}" title="Dismiss notification">✕</button>
      </div>
    `;
  }).join('');
  
  // Add click handlers for dismiss buttons (all notifications have X)
  notificationList.querySelectorAll('.notification-close-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const eventId = btn.dataset.dismissId;
      if (eventId && !notificationState.dismissedIds.has(eventId)) {
        // Update state first
        notificationState.dismissedIds.add(eventId);
        saveNotificationState();
        // Remove the item from DOM immediately for instant feedback
        const item = btn.closest('.notification-item');
        if (item) {
          item.style.opacity = '0';
          item.style.transform = 'translateX(100%)';
          setTimeout(() => {
            item.remove();
            // Check if list is empty and show empty state
            if (notificationList.children.length === 0) {
              notificationList.innerHTML = `
                <div class="notification-empty">
                  <div class="notification-empty-icon">📅</div>
                  <p>No upcoming events in the next 10 days</p>
                </div>
              `;
            }
          }, 200);
        }
        // Update badge immediately after state change
        updateNotificationBadge();
      }
    });
  });
  
  // Add click handlers to mark as read when clicking the item (but don't dismiss)
  notificationList.querySelectorAll('.notification-item').forEach(item => {
    item.addEventListener('click', () => {
      const eventId = item.dataset.eventId;
      if (eventId && !notificationState.readIds.has(eventId)) {
        notificationState.readIds.add(eventId);
        saveNotificationState();
        renderNotifications(); // Re-render to update UI
        updateNotificationBadge();
      }
    });
  });
}

let notificationToggle = null;
let isEventNotificationsInitialized = false;

function initEventNotifications() {
  // Guard: prevent multiple initialization
  if (isEventNotificationsInitialized) {
    return;
  }
  
  // Only initialize if user is logged in
  if (!currentUser) {
    // Remove existing toggle if exists (for logout case)
    if (notificationToggle && notificationToggle.parentNode) {
      notificationToggle.remove();
      notificationToggle = null;
    }
    isEventNotificationsInitialized = false;
    return;
  }
  
  // Mark as initialized
  isEventNotificationsInitialized = true;
  
  // Load saved notification state for current user
  loadNotificationState();
  
  // Create toggle button if not exists
  if (!notificationToggle) {
    notificationToggle = document.createElement('button');
    notificationToggle.id = 'notificationToggle';
    notificationToggle.className = 'notification-toggle-btn';
    notificationToggle.innerHTML = `
      🔔 Events
      <span id="notificationBadge" class="notification-badge hidden">0</span>
    `;
    
    const floatingContainer = document.querySelector('.floating-buttons-container');
    const ourJourneyBtn = document.getElementById('ourJourneyBtn');
    
    if (floatingContainer && ourJourneyBtn) {
      floatingContainer.insertBefore(notificationToggle, ourJourneyBtn);
    }
    
    const eventNotifications = document.getElementById('eventNotifications');
    
    // Toggle notification panel
    notificationToggle.addEventListener('click', () => {
      eventNotifications.classList.toggle('hidden');
      renderNotifications();
    });
    
    // Close when clicking outside
    document.addEventListener('click', (e) => {
      if (!eventNotifications.contains(e.target) && !notificationToggle.contains(e.target)) {
        eventNotifications.classList.add('hidden');
      }
    });
  }
  
  // Initial render and badge update
  renderNotifications();
  updateNotificationBadge();
  
  // Auto-refresh every hour
  setInterval(() => {
    if (currentUser && isEventNotificationsInitialized) {
      renderNotifications();
      updateNotificationBadge();
    }
  }, 60 * 60 * 1000);
}

// Update notification visibility on login/logout
function updateNotificationVisibility() {
  const eventNotifications = document.getElementById('eventNotifications');
  
  if (currentUser) {
    // User logged in - show notifications (only if not already initialized)
    if (!isEventNotificationsInitialized) {
      initEventNotifications();
    }
  } else {
    // User logged out - hide notifications and reset state
    isEventNotificationsInitialized = false;
    if (notificationToggle && notificationToggle.parentNode) {
      notificationToggle.remove();
      notificationToggle = null;
    }
    if (eventNotifications) {
      eventNotifications.classList.add('hidden');
    }
  }
}

// ============================================
// INIT
// ============================================

// Restore auth session immediately when DOM is ready
document.addEventListener("DOMContentLoaded", async () => {
  // First restore auth session before anything else
  await initAuth();
  
  // Run again after a short delay to ensure UI elements are rendered
  setTimeout(() => {
    restoreAuthSession();
  }, 0);
});

// Also restore auth when window is fully loaded to ensure navbar is ready
window.addEventListener("load", async () => {
  // Double-check auth state is reflected in UI
  if (currentUser && currentUser.username) {
    updateUserUI(currentUser.username);
  }
  // Force refresh event sidebar to ensure post IDs are included
  await populateEventSidebar();
});

window.addEventListener("load", async () => {
  // Initialize DOM elements
  postBtn = document.getElementById("postBtn");
  addMomentBtn = document.getElementById("addMomentBtn");
  cancelCreateBtn = document.getElementById("cancelCreate");
  postTitleInput = document.getElementById("postTitle");
  postLovedByInput = document.getElementById("postLovedBy");
  editor = document.getElementById("editor");
  adminDropdown = document.getElementById("adminDropdown");
  noteModal = document.getElementById("noteModal");
  modalDateTitle = document.getElementById("modalDateTitle");
  postsContainer = document.getElementById("postsContainer");
  createPanel = document.getElementById("createPanel");
  uploadProgressPanel = document.getElementById("uploadProgressPanel");
  uploadProgressList = document.getElementById("uploadProgressList");
  activeUploads = new Map();
  monthDisplay = document.getElementById("monthDisplay");
  calendarGrid = document.getElementById("calendarGrid");
  prevBtn = document.getElementById("prevBtn");
  nextBtn = document.getElementById("nextBtn");
  today = new Date();
  currentYear = today.getFullYear();
  currentMonth = today.getMonth();
  monthNames = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  weekdayNames = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  loginUsername = document.getElementById("loginUsername");
  loginPassword = document.getElementById("loginPassword");
  loginModal = document.getElementById("loginModal");
  
  // Auth already initialized in DOMContentLoaded
  await initAdminLoginFab(); // Initialize admin login FAB (updates UI based on currentUser)
  await initAdminDropdown(); // Initialize admin dropdown
  // initHistoryModal() - Moved to initAdminDropdown
  // initEventNotifications is now called in enableAdminMode after auth check

  renderCalendar(currentYear, currentMonth);

  // Setup navigation buttons
  prevBtn.addEventListener("click", async () => {
    currentMonth--;
    if (currentMonth < 0) { currentMonth = 11; currentYear--; }
    await renderCalendar(currentYear, currentMonth);
  });

  nextBtn.addEventListener("click", async () => {
    currentMonth++;
    if (currentMonth > 11) { currentMonth = 0; currentYear++; }
    await renderCalendar(currentYear, currentMonth);
  });

  // Setup navigation menu
  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      // Remove active class from all items
      navItems.forEach(nav => nav.classList.remove('active'));
      // Add active class to clicked item
      e.currentTarget.classList.add('active');
      
      // Handle navigation based on ID
      const navId = e.currentTarget.id;
      switch(navId) {
        case 'navHome':
          // Already on home, just scroll to top
          window.scrollTo({ top: 0, behavior: 'smooth' });
          break;
        case 'navGallery':
          // Show gallery (placeholder)
          showToast('Gallery coming soon! 📸', 'info');
          break;
        case 'navTimeline':
          // Show timeline panel
          openPanel('timelinePanel');
          break;
        case 'navAbout':
          // Show review panel
          openPanel('reviewPanel');
          break;
      }
    });
  });

  // Setup calendar click handler
  calendarGrid.addEventListener("click", async (e) => {
    const card = e.target.closest(".day-card");
    if (!card || card.classList.contains("empty") || card.classList.contains("other-month")) return;
    
    selectedDateKey = card.dataset.dateKey;
    
    const [y, m, d] = selectedDateKey.split("-").map(Number);
    modalDateTitle.textContent = `${d} ${monthNames[m-1]} ${y}`;
    
    // Show modal immediately with loading state
    noteModal.classList.remove("hidden");
    showLoadingState();
    
    // Then load data
    await loadPosts(selectedDateKey);
    
    // Always show feed mode if there are posts, otherwise show create mode for admins
    if (currentPosts.length > 0) {
      enterFeedMode();
    } else if (isAdminMode) {
      enterCreateMode(false);
    } else {
      // If not admin and no posts, show empty state
      enterFeedMode();
    }
  });

  // Setup modal close button
  document.getElementById("closeModal").addEventListener("click", () => {
    clearNoteUploadProgress();
    noteModal.classList.add("hidden");
    editingIndex = null;
  });

  // Setup add moment button
  addMomentBtn.addEventListener("click", () => enterCreateMode(false));
  
  // Setup cancel create button
  cancelCreateBtn.addEventListener("click", () => {
    clearNoteUploadProgress();
    if (currentPosts.length) enterFeedMode();
    else noteModal.classList.add("hidden");
  });

  // Setup post button
  postBtn.addEventListener("click", async () => {
    const title = postTitleInput.value.trim();
    const content = editor.innerHTML.trim();
    
    if (!title) {
      showToast("Title cannot be empty", "error");
      postTitleInput.focus();
      return;
    }
    
    // Check if content has text or images
    const hasText = editor.innerText.trim().length > 0;
    const hasImages = editor.querySelectorAll('img').length > 0;
    
    if (!hasText && !hasImages) {
      showToast("Content cannot be empty, write text or add an image", "error");
      editor.focus();
      return;
    }

    
    const now = new Date().toISOString();
    
    if (editingIndex !== null) {
      // EDIT: Update existing post and save only that post
      const post = currentPosts[editingIndex];
      post.title = title;
      post.content = content;
      post.updatedAt = now;
      post.editedBy = (currentUser && currentUser.username) ? currentUser.username : (currentUser || "");
      post.editedAt = now;
      
      await savePostToSupabase(post);
      
      // Log edit activity
      await logActivity('edited', post.title, post.id);
      
      editingIndex = null;
    } else {
      // NEW: Create new post
      const newPost = {
        dateKey: selectedDateKey,
        title: title,
        lovedBy: (currentUser && currentUser.username) ? currentUser.username : (currentUser || ""),
        content: content,
        createdAt: now,
        updatedAt: now,
        pinned: false
      };
      currentPosts.push(newPost);
      await savePostToSupabase(newPost);
      
      // Log create activity
      await logActivity('created', newPost.title, newPost.id);
    }

    
    await markDaysWithMoments(currentYear, currentMonth);
    await populateEventSidebar(); // Update event list after adding post
    
    // Reset modal header before entering feed mode
    resetModalHeader();
    
    enterFeedMode();
  });

  // Setup posts container click handler
  postsContainer.addEventListener("click", async (e) => {
    const card = e.target.closest(".post-card");
    if (!card) return;
    
    const index = parseInt(card.dataset.index);
    const post = currentPosts[index];
    
    // Check if click is on post-actions buttons or their children
    const postPin = e.target.closest(".post-pin");
    const postEdit = e.target.closest(".post-edit");
    const postDelete = e.target.closest(".post-delete");
    
    if (postPin) {
      post.pinned = !post.pinned;
      try {
        await updatePostPin(post);
        renderPostsList();
        await populateEventSidebar(); // Update event list after pinning/unpinning
      } catch (err) {
        // Revert pin state on error
        post.pinned = !post.pinned;
        renderPostsList();
        showToast("Failed to update pin status", "error");
      }
    }
    else if (postEdit) {
      editingIndex = index;
      postTitleInput.value = post.title || "";
      editor.innerHTML = post.content || "";
      enterCreateMode(true);
    }
    else if (postDelete) {
      showConfirmModal("Delete this moment?", "The moment will be moved to trash and can be recovered within 30 days. Continue?", async (confirmed) => {
        if (!confirmed) return;
        
        try {
          // Move to trash (soft delete)
          await moveToTrash(post);
          
          currentPosts.splice(index, 1);
          renderPostsList();
          await markDaysWithMoments(currentYear, currentMonth);
          await populateEventSidebar(); // Update event list after deleting post
          showToast("Moment moved to trash", "success");
        } catch (err) {
          showToast("Failed to delete: " + err.message, "error");
        }
      });
    }
  });

  // Track focus on input fields for emoji insertion
  if (postTitleInput) {
    postTitleInput.addEventListener("focus", () => { lastFocusedField = postTitleInput; });
  }
  if (postLovedByInput) {
    postLovedByInput.addEventListener("focus", () => { lastFocusedField = postLovedByInput; });
  }
  if (editor) {
    editor.addEventListener("focus", () => { lastFocusedField = editor; });
  }

  // Color palette handler
  document.querySelectorAll(".color-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const color = btn.dataset.color;
      document.execCommand("foreColor", false, color);
      editor.focus();
    });
  });

  // Image input handler with Supabase upload
  const imageInput = document.getElementById("imageInput");
  if (imageInput) {
    imageInput.addEventListener("change", async () => {
      const files = Array.from(imageInput.files);
      for (const file of files) {
        const uploadId = `img-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        addUploadItem(uploadId, file.name, "image");
        updateModalHeader('Uploading Image...');
        try {
          updateUploadProgress(uploadId, 10, "uploading", "Compressing image...");
          
          // Upload to Supabase Storage (with compression)
          const publicUrl = await uploadImageToSupabase(file);
          
          updateUploadProgress(uploadId, 80, "uploading", "Saving to editor...");
          
          const img = document.createElement("img");
          img.src = publicUrl;
          img.style.maxWidth = "100%";
          img.style.borderRadius = "12px";
          img.style.margin = "8px 0";
          editor.appendChild(img);
          
          updateUploadProgress(uploadId, 100, "completed", "Image uploaded successfully!");
          
          // Reset modal header after successful upload
          setTimeout(() => {
            resetModalHeader();
          }, 2000);
        } catch (err) {
          console.error("Image upload error:", err);
          updateUploadProgress(uploadId, 0, "error", "Upload failed: " + err.message);
          showToast("Failed to upload image: " + err.message, "error");
          
          // Reset modal header on error
          setTimeout(() => {
            resetModalHeader();
          }, 2000);
        }
      }
      imageInput.value = "";
    });
  }
  
  const submitLogin = document.getElementById("submitLogin");
  const cancelLogin = document.getElementById("cancelLogin");
  const closeLoginModal = document.getElementById("closeLoginModal");
  
  if (submitLogin) submitLogin.addEventListener("click", attemptLogin);
  if (cancelLogin) cancelLogin.addEventListener("click", () => loginModal.classList.add("hidden"));
  if (closeLoginModal) closeLoginModal.addEventListener("click", () => loginModal.classList.add("hidden"));
  
  // Settings modal elements
  const settingsModal = document.getElementById("settingsModal");
  const closeSettingsModal = document.getElementById("closeSettingsModal");
  const changePasswordModal = document.getElementById("changePasswordModal");
  const closeChangePasswordModal = document.getElementById("closeChangePasswordModal");
  const cancelChangePassword = document.getElementById("cancelChangePassword");
  const submitChangePassword = document.getElementById("submitChangePassword");
  const changePasswordBtn = document.getElementById("changePasswordBtn");
  
  if (closeSettingsModal) {
    closeSettingsModal.addEventListener("click", () => {
      settingsModal.classList.add("hidden");
    });
  }
  
  // Close settings modal when clicking outside
  if (settingsModal) {
    settingsModal.addEventListener("click", (e) => {
      if (e.target === settingsModal) {
        settingsModal.classList.add("hidden");
      }
    });
  }
  
  // Settings modal - change password button
  if (changePasswordBtn) {
    changePasswordBtn.addEventListener("click", () => {
      settingsModal.classList.add("hidden");
      changePasswordModal.classList.remove("hidden");
      // Clear inputs
      document.getElementById("currentPassword").value = "";
      document.getElementById("newPassword").value = "";
      document.getElementById("confirmNewPassword").value = "";
      document.getElementById("changePasswordError").classList.add("hidden");
    });
  }
  
  if (closeChangePasswordModal) {
    closeChangePasswordModal.addEventListener("click", () => {
      changePasswordModal.classList.add("hidden");
    });
  }
  
  if (cancelChangePassword) {
    cancelChangePassword.addEventListener("click", () => {
      changePasswordModal.classList.add("hidden");
    });
  }
  
  if (submitChangePassword) {
    submitChangePassword.addEventListener("click", async () => {
      const current = document.getElementById("currentPassword").value;
      const newPass = document.getElementById("newPassword").value;
      const confirm = document.getElementById("confirmNewPassword").value;
      const errorEl = document.getElementById("changePasswordError");
      const submitBtn = document.getElementById("submitChangePassword");
      
      // Validate
      if (!current || !newPass || !confirm) {
        errorEl.textContent = "All fields must be filled!";
        errorEl.classList.remove("hidden");
        return;
      }
      
      if (newPass !== confirm) {
        errorEl.textContent = "New passwords do not match!";
        errorEl.classList.remove("hidden");
        return;
      }
      
      if (newPass.length < 8) {
        errorEl.textContent = "Password must be at least 8 characters!";
        errorEl.classList.remove("hidden");
        return;
      }
      
      // Loading state
      const originalText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Changing...';
      errorEl.classList.add("hidden");
      
      try {
        await API.post('/auth/change-password', {
          currentPassword: current,
          newPassword: newPass,
        });
        
        // Success - close modal and clear form
        changePasswordModal.classList.add("hidden");
        document.getElementById("currentPassword").value = '';
        document.getElementById("newPassword").value = '';
        document.getElementById("confirmNewPassword").value = '';
        
        // Show success toast
        const toast = document.getElementById('toastContainer');
        if (toast) {
          const toastEl = document.createElement('div');
          toastEl.className = 'toast success';
          toastEl.textContent = 'Password changed successfully!';
          toast.appendChild(toastEl);
          setTimeout(() => toastEl.remove(), 3000);
        }
      } catch (err) {
        const message = err.message || 'Failed to change password';
        errorEl.textContent = message;
        errorEl.classList.remove("hidden");
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    });
  }
  
  loginModal.addEventListener("click", (e) => {
    if (e.target === loginModal) loginModal.classList.add("hidden");
  });
  
  // Our Journey modal handlers
  const ourJourneyBtn = document.getElementById("ourJourneyBtn");
  const ourJourneyModal = document.getElementById("ourJourneyModal");
  const closeOurJourneyModal = document.getElementById("closeOurJourneyModal");
  const ourJourneyContent = document.getElementById("ourJourneyContent");
  
  function calculateDaysTogether() {
    const startDate = new Date("2025-10-19T08:00:00");
    const now = new Date();
    const diffMs = now - startDate;
    
    if (diffMs < 0) {
      return "Our journey begins on October 19, 2025 at 8 AM <i class='fas fa-heart'></i>";
    }
    
    // Calculate all time units
    const diffSeconds = Math.floor(diffMs / 1000);
    const diffMinutes = Math.floor(diffSeconds / 60);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);
    
    // Calculate years, months, remaining days
    let years = Math.floor(diffDays / 365);
    let remainingDays = diffDays % 365;
    let months = Math.floor(remainingDays / 30);
    let days = remainingDays % 30;
    let hours = diffHours % 24;
    let minutes = diffMinutes % 60;
    let seconds = diffSeconds % 60;
    
    return `${years} years, ${months} months, ${days} days, ${hours} hours, ${minutes} minutes, ${seconds} seconds <i class='fas fa-heart'></i>`;
  }
  
  let journeyInterval = null;
  
  function startLiveJourneyUpdate() {
    // Update immediately
    if (ourJourneyContent && !ourJourneyModal.classList.contains('hidden')) {
      getFullJourneyContent().then(html => {
        ourJourneyContent.innerHTML = html;
      });
    }
    
    // Then update every second
    journeyInterval = setInterval(() => {
      if (ourJourneyContent && !ourJourneyModal.classList.contains('hidden')) {
        getFullJourneyContent().then(html => {
          ourJourneyContent.innerHTML = html;
        });
      }
    }, 1000);
  }
  
  function stopLiveJourneyUpdate() {
    if (journeyInterval) {
      clearInterval(journeyInterval);
      journeyInterval = null;
    }
  }
  
  function calculateTotalDays() {
    const startDate = new Date("2025-10-19T08:00:00");
    const now = new Date();
    const diffMs = now - startDate;
    
    if (diffMs < 0) {
      return "Our journey begins on October 19, 2025 at 8 AM <i class='fas fa-heart'></i>";
    }
    
    const totalDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    return `${totalDays} days <i class='fas fa-heart'></i>`;
  }
  
  async function calculateDatesWeKeep() {
    // Count unique dates with posts from October 19, 2025 onwards
    const startDate = new Date(2025, 9, 19); // October 19, 2025
    const allDates = offlineStorage.getAllDates();
    let count = 0;
    
    for (const dateKey of allDates) {
      const [year, month, day] = dateKey.split('-').map(Number);
      const date = new Date(year, month - 1, day);
      
      if (date >= startDate) {
        const posts = offlineStorage.getPosts(dateKey);
        if (posts && posts.length > 0) {
          count++;
        }
      }
    }
    
    // Also check Supabase for online posts
    try {
      const { data, error } = { data: [], error: null }; // await supabaseClient
        .from(window.SUPABASE_CONFIG.TABLES.MOMENTS)
        .select("date_key")
        .gte("date_key", "2025-10-19");
      
      if (!error && data) {
        const uniqueDates = new Set(data.map(post => post.date_key));
        // Add dates not in offline storage
        uniqueDates.forEach(dateKey => {
          if (!allDates.includes(dateKey)) {
            count++;
          }
        });
      }
    } catch (err) {
      console.warn("Failed to fetch dates from Supabase:", err);
    }
    
    return count;
  }

  async function calculateTheStoryWereWriting() {
    // Count total posts from October 19, 2025 onwards
    const startDate = new Date(2025, 9, 19); // October 19, 2025
    const allDates = offlineStorage.getAllDates();
    let totalCount = 0;
    
    for (const dateKey of allDates) {
      const [year, month, day] = dateKey.split('-').map(Number);
      const date = new Date(year, month - 1, day);
      
      if (date >= startDate) {
        const posts = offlineStorage.getPosts(dateKey);
        if (posts) {
          totalCount += posts.length;
        }
      }
    }
    
    // Also count from Supabase
    try {
      const { data, error } = { data: [], error: null }; // await supabaseClient
        .from(window.SUPABASE_CONFIG.TABLES.MOMENTS)
        .select("id")
        .gte("date_key", "2025-10-19");
      
      if (!error && data) {
        totalCount += data.length;
      }
    } catch (err) {
      console.warn("Failed to count posts from Supabase:", err);
    }
    
    return totalCount;
  }
  
  async function getFullJourneyContent() {
    const datesWeKeep = await calculateDatesWeKeep();
    const theStoryWereWriting = await calculateTheStoryWereWriting();
    
    return `
      <div class="journey-full-content">
        <div class="journey-item-full">
          <h4>Days Together</h4>
          <p>${calculateDaysTogether()}</p>
        </div>
        <div class="journey-item-full">
          <h4>Total Days Together</h4>
          <p>${calculateTotalDays()}</p>
        </div>
        <div class="journey-item-full">
          <h4>Dates We Keep</h4>
          <p>${datesWeKeep} dates filled with memories since October 19, 2025 💑</p>
        </div>
        <div class="journey-item-full">
          <h4>The Story We're Writing</h4>
          <p>${theStoryWereWriting} moments captured since October 19, 2025 ✨</p>
        </div>
      </div>
    `;
  }
  
  // Setup notification button
  const notificationBtn = document.getElementById("notificationBtn");
  if (notificationBtn) {
    notificationBtn.addEventListener("click", () => {
      const eventNotifications = document.getElementById("eventNotifications");
      eventNotifications.classList.toggle("hidden");
    });
  }
  
  // Close notifications when clicking outside
  document.addEventListener("click", (e) => {
    const eventNotifications = document.getElementById("eventNotifications");
    const notificationBtn = document.getElementById("notificationBtn");
    if (!eventNotifications.classList.contains("hidden") && 
        !eventNotifications.contains(e.target) && 
        !notificationBtn.contains(e.target)) {
      eventNotifications.classList.add("hidden");
    }
  });
  
  if (ourJourneyBtn && ourJourneyModal) {
    ourJourneyBtn.addEventListener("click", () => {
      // Clear any existing interval first
      stopLiveJourneyUpdate();
      if (ourJourneyContent) {
        getFullJourneyContent().then(html => {
          ourJourneyContent.innerHTML = html;
        });
      }
      ourJourneyModal.classList.remove("hidden");
      startLiveJourneyUpdate();
    });
  }
  
  if (closeOurJourneyModal && ourJourneyModal) {
    closeOurJourneyModal.addEventListener("click", () => {
      ourJourneyModal.classList.add("hidden");
      stopLiveJourneyUpdate();
    });
  }
  
  // Close modal when clicking outside
  if (ourJourneyModal) {
    ourJourneyModal.addEventListener("click", (e) => {
      if (e.target === ourJourneyModal) {
        ourJourneyModal.classList.add("hidden");
        stopLiveJourneyUpdate();
      }
    });
  }
  
  // Also stop interval when page is hidden (tab switched)
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && ourJourneyModal && !ourJourneyModal.classList.contains('hidden')) {
      stopLiveJourneyUpdate();
    } else if (!document.hidden && ourJourneyModal && !ourJourneyModal.classList.contains('hidden')) {
      startLiveJourneyUpdate();
    }
  });
  
  // Initialize theme from localStorage
  const savedTheme = localStorage.getItem('theme');
  if (savedTheme === 'dark') {
    document.body.classList.add('dark-mode');
  }
  
  // Add keyboard shortcut for dark mode (Ctrl/Cmd + Shift + D)
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'D') {
      e.preventDefault();
      document.body.classList.toggle('dark-mode');
      localStorage.setItem('theme', document.body.classList.contains('dark-mode') ? 'dark' : 'light');
    }
  });
  
  // Theme toggle functionality in settings
  const themeLight = document.getElementById('themeLight');
  const themeDark = document.getElementById('themeDark');
  
  // Set initial theme button states
  if (document.body.classList.contains('dark-mode')) {
    themeLight?.classList.remove('active');
    themeDark?.classList.add('active');
  } else {
    themeLight?.classList.add('active');
    themeDark?.classList.remove('active');
  }
  
  if (themeLight) {
    themeLight.addEventListener('click', () => {
      document.body.classList.remove('dark-mode');
      localStorage.setItem('theme', 'light');
      themeLight.classList.add('active');
      themeDark?.classList.remove('active');
    });
  }
  
  if (themeDark) {
    themeDark.addEventListener('click', () => {
      document.body.classList.add('dark-mode');
      localStorage.setItem('theme', 'dark');
      themeDark.classList.add('active');
      themeLight?.classList.remove('active');
    });
  }
  
  // Mobile Navigation Event Listeners
  // These are also handled in mobile-menu.js but adding here for compatibility
  const mobileNavItems = [
    'navHomeMobile', 'navGalleryMobile', 'navTimelineMobile', 'navAboutMobile',
    'notificationBtnMobile', 'ourJourneyBtnMobile'
  ];
  
  mobileNavItems.forEach(id => {
    const element = document.getElementById(id);
    if (element) {
      element.addEventListener('click', function() {
        // Handle navigation clicks if needed
        const navId = id.replace('Mobile', '');
        console.log(`Mobile nav clicked: ${navId}`);
        
        // Handle panel opening for mobile
        if (navId === 'navTimeline') {
          openPanel('timelinePanel');
        } else if (navId === 'navAbout') {
          openPanel('reviewPanel');
        }
      });
    }
  });
});

// Panel Control Functions
function openPanel(panelId) {
  const panel = document.getElementById(panelId);
  const overlay = document.getElementById('panelOverlay');
  
  if (panel && overlay) {
    // Close any other open panels first
    closeAllPanels();
    
    // Show the panel
    panel.classList.add('active');
    overlay.classList.add('active');
    
    // Prevent body scroll
    document.body.style.overflow = 'hidden';
  }
}

function closePanel(panelId) {
  const panel = document.getElementById(panelId);
  const overlay = document.getElementById('panelOverlay');
  
  if (panel && overlay) {
    panel.classList.remove('active');
    overlay.classList.remove('active');
    
    // Restore body scroll
    document.body.style.overflow = '';
    
    // Navigate back to home when closing timeline or review panel
    if (panelId === 'timelinePanel' || panelId === 'reviewPanel') {
      // Sync navigation states to home
      document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
      });
      
      // Set home nav as active
      const mobileHome = document.getElementById('navHomeMobile');
      const desktopHome = document.getElementById('navHome');
      
      if (mobileHome) mobileHome.classList.add('active');
      if (desktopHome) desktopHome.classList.add('active');
      
      // Scroll to top for better UX
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
}

function closeAllPanels() {
  const panels = document.querySelectorAll('.sliding-panel');
  const overlay = document.getElementById('panelOverlay');
  
  panels.forEach(panel => {
    panel.classList.remove('active');
  });
  
  if (overlay) {
    overlay.classList.remove('active');
  }
  
  // Restore body scroll
  document.body.style.overflow = '';
  
  // Check if any of the closed panels were timeline or review
  const hadTimelineOrReview = Array.from(panels).some(panel => 
    (panel.id === 'timelinePanel' || panel.id === 'reviewPanel') && panel.classList.contains('active')
  );
  
  if (hadTimelineOrReview) {
    // Sync navigation states to home
    document.querySelectorAll('.nav-item').forEach(item => {
      item.classList.remove('active');
    });
    
    // Set home nav as active
    const mobileHome = document.getElementById('navHomeMobile');
    const desktopHome = document.getElementById('navHome');
    
    if (mobileHome) mobileHome.classList.add('active');
    if (desktopHome) desktopHome.classList.add('active');
    
    // Scroll to top for better UX
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

// Listen for messages from iframes (e.g., timeline requesting calendar data)
window.addEventListener('message', function(e) {
  console.log('Main page received message:', e.data);
  
  if (e.data.type === 'REQUEST_CALENDAR_POSTS') {
    console.log('=== Processing calendar posts request ===');
    
    // Collect all calendar posts
    const allPosts = [];
    
    console.log('Scanning localStorage for posts...');
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('posts_')) {
        const dateKey = key.replace('posts_', '');
        const posts = JSON.parse(localStorage.getItem(key) || '[]');
        console.log(`Found ${posts.length} posts for ${dateKey}`);
        
        posts.forEach(post => {
          allPosts.push({
            ...post,
            dateKey: dateKey
          });
        });
      }
    }
    
    console.log(`Total posts to send: ${allPosts.length}`);
    
    // Send posts back to the requesting iframe
    e.source.postMessage({
      type: 'CALENDAR_POSTS_RESPONSE',
      posts: allPosts
    }, '*');
    
    console.log('Sent response to iframe');
  }
});
