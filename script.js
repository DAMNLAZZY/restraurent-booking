// ===== Nipha Winery — Booking & Interaction Logic =====

document.addEventListener('DOMContentLoaded', () => {

  // ===== NAVBAR SCROLL EFFECT =====
  const navbar = document.getElementById('navbar');
  
  const handleScroll = () => {
    if (window.scrollY > 60) {
      navbar.classList.add('scrolled');
    } else {
      navbar.classList.remove('scrolled');
    }
  };
  
  window.addEventListener('scroll', handleScroll, { passive: true });

  // ===== ACTIVE NAV LINK HIGHLIGHT =====
  const sections = document.querySelectorAll('section[id]');
  const navLinks = document.querySelectorAll('.navbar-links a:not(.nav-book-btn)');

  const highlightNav = () => {
    const scrollY = window.scrollY + 200;
    sections.forEach(section => {
      const top = section.offsetTop;
      const height = section.offsetHeight;
      const id = section.getAttribute('id');
      if (scrollY >= top && scrollY < top + height) {
        navLinks.forEach(link => {
          link.classList.remove('active');
          if (link.getAttribute('href') === `#${id}`) {
            link.classList.add('active');
          }
        });
      }
    });
  };

  window.addEventListener('scroll', highlightNav, { passive: true });

  // ===== SCROLL REVEAL ANIMATIONS =====
  const revealElements = document.querySelectorAll('.reveal');
  
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.15,
    rootMargin: '0px 0px -50px 0px'
  });

  revealElements.forEach(el => revealObserver.observe(el));

  // ===== SMOOTH SCROLL FOR ANCHOR LINKS =====
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', (e) => {
      e.preventDefault();
      const target = document.querySelector(anchor.getAttribute('href'));
      if (target) {
        const navHeight = navbar.offsetHeight;
        const targetPosition = target.offsetTop - navHeight - 20;
        window.scrollTo({
          top: targetPosition,
          behavior: 'smooth'
        });
      }
    });
  });

  // ===== BOOKING SYSTEM =====
  const bookingState = {
    date: '',
    time: '',
    name: '',
    email: '',
    phone: '',
    guests: '',
    allergies: [],
    specialRequests: '',
    currentStep: 1
  };

  // DOM elements
  const steps = document.querySelectorAll('.booking-step');
  const panels = document.querySelectorAll('.booking-panel');
  const dateInput = document.getElementById('bookingDate');
  const timeSlotsGrid = document.getElementById('timeSlotsGrid');
  const timeSlots = document.querySelectorAll('.time-slot');
  const successPanel = document.getElementById('bookingSuccess');
  const bookingWrapper = document.getElementById('bookingWrapper');

  // Set min date to 2 days from today
  const today = new Date();
  today.setDate(today.getDate() + 2);
  const minDateStr = today.toISOString().split('T')[0];
  dateInput.setAttribute('min', minDateStr);
  
  // Set max date to 90 days from now (approx 3 months)
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + 90);
  dateInput.setAttribute('max', maxDate.toISOString().split('T')[0]);

  // Fetch real slot availability from database
  const loadSlotAvailability = async (date) => {
    timeSlots.forEach(slot => {
      slot.classList.remove('unavailable', 'selected');
    });

    try {
      const res = await fetch(`/api/reservations/slots/${date}`);
      if (res.ok) {
        const data = await res.json();
        
        if (data.blockedDay) {
          // If the day is blocked, mark all slots unavailable and show a message
          timeSlots.forEach(slot => {
            slot.classList.add('unavailable');
          });
          // Find or create error message div
          let errDiv = document.getElementById('blocked-msg');
          if (!errDiv) {
            errDiv = document.createElement('div');
            errDiv.id = 'blocked-msg';
            errDiv.style.gridColumn = '1/-1';
            errDiv.style.color = 'var(--color-burgundy)';
            errDiv.style.fontWeight = 'bold';
            errDiv.style.textAlign = 'center';
            errDiv.style.padding = '10px';
            timeSlotsGrid.prepend(errDiv);
          }
          errDiv.textContent = `Sorry, we are closed on this date: ${data.reason || 'Private Event'}`;
          return;
        }

        // Clear error message if it exists
        const errDiv = document.getElementById('blocked-msg');
        if (errDiv) errDiv.remove();

        const bookedSlots = data.bookedSlots || [];
        timeSlots.forEach(slot => {
          if (bookedSlots.includes(slot.dataset.time)) {
            slot.classList.add('unavailable');
          }
        });
      }
    } catch (err) {
      console.error('Failed to load availability:', err);
    }
  };

  // Date change handler
  dateInput.addEventListener('change', async (e) => {
    bookingState.date = e.target.value;
    bookingState.time = '';
    await loadSlotAvailability(e.target.value);
    updateStep1NextBtn();
  });

  // Time slot selection
  timeSlotsGrid.addEventListener('click', (e) => {
    const slot = e.target.closest('.time-slot');
    if (!slot || slot.classList.contains('unavailable')) return;

    timeSlots.forEach(s => s.classList.remove('selected'));
    slot.classList.add('selected');
    bookingState.time = slot.dataset.time;
    updateStep1NextBtn();
  });

  // Enable/disable step 1 next button
  const updateStep1NextBtn = () => {
    const btn = document.getElementById('step1Next');
    btn.disabled = !(bookingState.date && bookingState.time);
  };

  // Navigate between steps
  const goToStep = (stepNum) => {
    bookingState.currentStep = stepNum;
    
    steps.forEach(s => {
      const sNum = parseInt(s.dataset.step);
      s.classList.remove('active', 'completed');
      if (sNum === stepNum) s.classList.add('active');
      if (sNum < stepNum) s.classList.add('completed');
    });

    panels.forEach(p => p.classList.remove('active'));
    const targetPanel = document.getElementById(`step${stepNum}`);
    if (targetPanel) {
      targetPanel.classList.add('active');
    }
  };

  // Step 1 → Step 2
  document.getElementById('step1Next').addEventListener('click', () => {
    if (!bookingState.date || !bookingState.time) {
      showToast('Please select a date and time slot.');
      return;
    }
    goToStep(2);
  });

  // Step 2 → Back to Step 1
  document.getElementById('step2Back').addEventListener('click', () => {
    goToStep(1);
  });

  // Step 2 → Step 3 (with validation)
  document.getElementById('step2Next').addEventListener('click', () => {
    if (!validateStep2()) return;
    
    // Collect data
    bookingState.name = document.getElementById('guestName').value.trim();
    bookingState.email = document.getElementById('guestEmail').value.trim();
    bookingState.phone = document.getElementById('guestPhone').value.trim();
    bookingState.guests = document.getElementById('guestCount').value;
    bookingState.specialRequests = document.getElementById('specialRequests').value.trim();
    
    const checkedAllergies = document.querySelectorAll('input[name="allergy"]:checked');
    bookingState.allergies = Array.from(checkedAllergies).map(cb => cb.value);

    // Populate confirmation
    populateConfirmation();
    goToStep(3);
  });

  // Step 3 → Back to Step 2
  document.getElementById('step3Back').addEventListener('click', () => {
    goToStep(2);
  });

  // Confirm booking — POST to API
  document.getElementById('confirmBooking').addEventListener('click', async () => {
    const confirmBtn = document.getElementById('confirmBooking');
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Submitting...';

    try {
      const payload = {
        guest_name: bookingState.name,
        email: bookingState.email,
        phone: bookingState.phone,
        guest_count: bookingState.guests,
        booking_date: bookingState.date,
        time_slot: bookingState.time,
        allergies: bookingState.allergies.join(', '),
        special_requests: bookingState.specialRequests
      };

      const res = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json();
        // If conflict (409) or other API error, we show exactly the error msg
        throw new Error(err.error || 'Failed to submit reservation');
      }

      // Success — show confirmation
      document.querySelector('.booking-steps').style.display = 'none';
      panels.forEach(p => p.classList.remove('active'));
      successPanel.classList.add('active');
      showToast('🎉 Reservation confirmed successfully!');

    } catch (err) {
      showToast(`⚠️ ${err.message}`);
      // Refresh slot availability in case it got filled while they were typing
      if (bookingState.date) {
        loadSlotAvailability(bookingState.date);
      }
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.textContent = '✓ Confirm Reservation';
    }
  });

  // New booking
  document.getElementById('newBooking').addEventListener('click', () => {
    // Reset everything
    resetBooking();
  });

  // ===== VALIDATION =====
  const validateStep2 = () => {
    let isValid = true;

    // Name
    const name = document.getElementById('guestName');
    const nameError = document.getElementById('nameError');
    if (!name.value.trim()) {
      name.classList.add('error');
      nameError.classList.add('visible');
      isValid = false;
    } else {
      name.classList.remove('error');
      nameError.classList.remove('visible');
    }

    // Email
    const email = document.getElementById('guestEmail');
    const emailError = document.getElementById('emailError');
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.value.trim() || !emailRegex.test(email.value.trim())) {
      email.classList.add('error');
      emailError.classList.add('visible');
      isValid = false;
    } else {
      email.classList.remove('error');
      emailError.classList.remove('visible');
    }

    // Phone
    const phone = document.getElementById('guestPhone');
    const phoneError = document.getElementById('phoneError');
    if (!phone.value.trim()) {
      phone.classList.add('error');
      phoneError.classList.add('visible');
      isValid = false;
    } else {
      phone.classList.remove('error');
      phoneError.classList.remove('visible');
    }

    // Guest count
    const guests = document.getElementById('guestCount');
    const countError = document.getElementById('countError');
    if (!guests.value) {
      guests.classList.add('error');
      countError.classList.add('visible');
      isValid = false;
    } else {
      guests.classList.remove('error');
      countError.classList.remove('visible');
    }

    if (!isValid) {
      showToast('Please fill in all required fields.');
    }

    return isValid;
  };

  // Clear error on input
  ['guestName', 'guestEmail', 'guestPhone', 'guestCount'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener('input', () => {
      el.classList.remove('error');
      const errorEl = el.nextElementSibling;
      if (errorEl && errorEl.classList.contains('error-message')) {
        errorEl.classList.remove('visible');
      }
    });
    el.addEventListener('change', () => {
      el.classList.remove('error');
      const errorEl = el.nextElementSibling;
      if (errorEl && errorEl.classList.contains('error-message')) {
        errorEl.classList.remove('visible');
      }
    });
  });

  // ===== CONFIRMATION PANEL =====
  const populateConfirmation = () => {
    const summary = document.getElementById('confirmationSummary');
    
    // Format date
    const dateObj = new Date(bookingState.date + 'T00:00:00');
    const formattedDate = dateObj.toLocaleDateString('en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const allergyText = bookingState.allergies.length > 0 
      ? bookingState.allergies.join(', ') 
      : 'None specified';

    const requestsText = bookingState.specialRequests || 'None';

    summary.innerHTML = `
      <div class="confirm-row">
        <span class="confirm-label">📅 Date</span>
        <span class="confirm-value">${formattedDate}</span>
      </div>
      <div class="confirm-row">
        <span class="confirm-label">🕐 Time</span>
        <span class="confirm-value">${bookingState.time}</span>
      </div>
      <div class="confirm-row">
        <span class="confirm-label">👤 Name</span>
        <span class="confirm-value">${escapeHtml(bookingState.name)}</span>
      </div>
      <div class="confirm-row">
        <span class="confirm-label">✉️ Email</span>
        <span class="confirm-value">${escapeHtml(bookingState.email)}</span>
      </div>
      <div class="confirm-row">
        <span class="confirm-label">📞 Phone</span>
        <span class="confirm-value">${escapeHtml(bookingState.phone)}</span>
      </div>
      <div class="confirm-row">
        <span class="confirm-label">👥 Guests</span>
        <span class="confirm-value">${bookingState.guests} ${parseInt(bookingState.guests) === 1 ? 'Guest' : 'Guests'}</span>
      </div>
      <div class="confirm-row">
        <span class="confirm-label">⚠️ Allergies</span>
        <span class="confirm-value">${escapeHtml(allergyText)}</span>
      </div>
      <div class="confirm-row">
        <span class="confirm-label">📝 Special Requests</span>
        <span class="confirm-value">${escapeHtml(requestsText)}</span>
      </div>
    `;
  };

  // ===== RESET BOOKING =====
  const resetBooking = () => {
    // Reset state
    bookingState.date = '';
    bookingState.time = '';
    bookingState.name = '';
    bookingState.email = '';
    bookingState.phone = '';
    bookingState.guests = '';
    bookingState.allergies = [];
    bookingState.specialRequests = '';
    bookingState.currentStep = 1;

    // Reset form fields
    dateInput.value = '';
    document.getElementById('guestName').value = '';
    document.getElementById('guestEmail').value = '';
    document.getElementById('guestPhone').value = '';
    document.getElementById('guestCount').selectedIndex = 0;
    document.getElementById('specialRequests').value = '';
    
    document.querySelectorAll('input[name="allergy"]').forEach(cb => cb.checked = false);
    timeSlots.forEach(s => s.classList.remove('selected', 'unavailable'));

    // Reset UI
    document.querySelector('.booking-steps').style.display = 'flex';
    successPanel.classList.remove('active');
    goToStep(1);
    updateStep1NextBtn();

    // Clear errors
    document.querySelectorAll('.form-input, .form-select').forEach(el => el.classList.remove('error'));
    document.querySelectorAll('.error-message').forEach(el => el.classList.remove('visible'));
  };

  // ===== TOAST NOTIFICATION =====
  const showToast = (message) => {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3500);
  };

  // ===== UTILITY =====
  const escapeHtml = (text) => {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  };

});
