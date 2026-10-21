// Mobile Menu JavaScript
document.addEventListener('DOMContentLoaded', function() {
  const mobileMenuToggle = document.getElementById('mobileMenuToggle');
  const mobileNavMenu = document.getElementById('mobileNavMenu');
  const mobileNavOverlay = document.getElementById('mobileNavOverlay');
  
  // Toggle mobile menu
  function toggleMobileMenu() {
    mobileMenuToggle.classList.toggle('active');
    mobileNavMenu.classList.toggle('active');
    mobileNavOverlay.classList.toggle('active');
    
    // Prevent body scroll when menu is open
    if (mobileNavMenu.classList.contains('active')) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
  }
  
  // Close mobile menu
function closeMobileMenu() {
    if (mobileMenuToggle) mobileMenuToggle.classList.remove('active');
    if (mobileNavMenu) mobileNavMenu.classList.remove('active');
    if (mobileNavOverlay) mobileNavOverlay.classList.remove('active');
    document.body.style.overflow = '';
  }
  
  // Event listeners
  if (mobileMenuToggle) {
mobileMenuToggle?.addEventListener('click', toggleMobileMenu);
  }
  
  if (mobileNavOverlay) {
    mobileNavOverlay.addEventListener('click', closeMobileMenu);
  }
  
  // Close menu when clicking on a nav item
  const mobileNavItems = document.querySelectorAll('.mobile-nav-menu .nav-item');
  mobileNavItems.forEach(item => {
    item.addEventListener('click', function() {
      // Don't close if it's a notification button with badge
      if (!this.id.includes('notification') || this.querySelector('.notification-badge').classList.contains('hidden')) {
        closeMobileMenu();
      }
    });
  });
  
  // Handle ESC key
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && mobileNavMenu.classList.contains('active')) {
      closeMobileMenu();
    }
  });
  
  // Sync active states between mobile and desktop nav
  function syncNavStates(activeId) {
    // Remove active from all nav items
    document.querySelectorAll('.nav-item').forEach(item => {
      item.classList.remove('active');
    });
    
    // Add active to clicked
    const mobileItem = document.getElementById(activeId + 'Mobile');
    const desktopItem = document.getElementById(activeId);
    
    if (mobileItem) mobileItem.classList.add('active');
    if (desktopItem) desktopItem.classList.add('active');
  }
  
  // Handle navigation clicks - just sync states for now
  // Since this is a single page app, we don't need to switch sections
  const navIds = ['navHome', 'navTimeline', 'navAbout'];
  navIds.forEach(id => {
    // Mobile buttons
    const mobileBtn = document.getElementById(id + 'Mobile');
    if (mobileBtn) {
      mobileBtn.addEventListener('click', function(e) {
        e.preventDefault();
        syncNavStates(id);
        console.log(`Mobile navigation: ${id}`);
        
        // Add specific actions if needed
        switch(id) {
          case 'navHome':
            // Scroll to top or show calendar
            window.scrollTo({ top: 0, behavior: 'smooth' });
            break;
          case 'navTimeline':
            // Show timeline view
            console.log('Timeline clicked');
            break;
          case 'navAbout':
            // Open about modal
            console.log('About clicked');
            break;
        }
      });
    }
    
    // Desktop buttons
    const desktopBtn = document.getElementById(id);
    if (desktopBtn) {
      desktopBtn.addEventListener('click', function(e) {
        e.preventDefault();
        syncNavStates(id);
        console.log(`Desktop navigation: ${id}`);
      });
    }
  });
  
  // Handle notification buttons
  const notificationBtnMobile = document.getElementById('notificationBtnMobile');
  const notificationBtn = document.getElementById('notificationBtn');
  
  if (notificationBtnMobile) {
    notificationBtnMobile.addEventListener('click', function(e) {
      e.preventDefault();
      console.log('Mobile notification button clicked');
      // Close mobile menu
      closeMobileMenu();
      
      // Trigger notification panel if it exists
      if (notificationBtn) {
        notificationBtn.click();
      }
    });
  }
  
  // Handle journey buttons
  const ourJourneyBtnMobile = document.getElementById('ourJourneyBtnMobile');
  const ourJourneyBtn = document.getElementById('ourJourneyBtn');
  
  if (ourJourneyBtnMobile) {
    ourJourneyBtnMobile.addEventListener('click', function(e) {
      e.preventDefault();
      console.log('Mobile journey button clicked');
      syncNavStates('ourJourneyBtn');
      closeMobileMenu();
      
      // Trigger desktop journey button if it exists
      if (ourJourneyBtn) {
        ourJourneyBtn.click();
      }
    });
  }
  
  // Handle login button
  const loginBtnMobile = document.getElementById('loginBtnMobile');
  const loginDropdownBtn = document.getElementById('loginDropdownBtn');
  
  if (loginBtnMobile) {
    loginBtnMobile.addEventListener('click', function(e) {
      e.preventDefault();
      console.log('Mobile login button clicked');
      closeMobileMenu();
      
      // Open login modal
      const loginModal = document.getElementById('loginModal');
      if (loginModal) {
        loginModal.classList.remove('hidden');
      }
    });
  }
});
