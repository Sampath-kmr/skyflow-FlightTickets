/**
 * SkyFlow Flight Booking Engine
 * Core application state, UI router, mock database, filters, seat picker, localStorage, Auth Gate & Theme Toggling
 */

// Global State
const state = {
    currentView: 'view-login', // Default is login wall now
    user: null, // Logged in user info {name, email}
    searchParams: {
        tripType: 'round-trip',
        from: null,
        to: null,
        departureDate: '',
        returnDate: '',
        passengers: { adults: 1, children: 0, infants: 0 },
        cabinClass: 'Economy'
    },
    flights: [],
    selectedFlight: null,
    selectedSeats: [], // Array of seat numbers selected during this flow
    bookings: [], // Saved bookings from localStorage
    bookingToDelete: null // Tracks ref code of booking to cancel in modal
};

// Mock Airports Database
const airports = [
    { city: "New York", name: "John F. Kennedy Intl", code: "JFK", country: "United States" },
    { city: "London", name: "Heathrow Airport", code: "LHR", country: "United Kingdom" },
    { city: "Paris", name: "Charles de Gaulle", code: "CDG", country: "France" },
    { city: "Tokyo", name: "Narita Intl", code: "NRT", country: "Japan" },
    { city: "Dubai", name: "Dubai Intl", code: "DXB", country: "United Arab Emirates" },
    { city: "Los Angeles", name: "Los Angeles Intl", code: "LAX", country: "United States" },
    { city: "Singapore", name: "Changi Airport", code: "SIN", country: "Singapore" },
    { city: "Sydney", name: "Kingsford Smith", code: "SYD", country: "Australia" },
    { city: "Frankfurt", name: "Frankfurt Airport", code: "FRA", country: "Germany" },
    { city: "Rome", name: "Fiumicino Airport", code: "FCO", country: "Italy" }
];

// Mock Carriers Configuration (Quantum is now primary Orange)
const carriers = {
    'Quantum Airlines': { code: 'QA', color: '#f97316', icon: `<path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>` },
    'Apex Air': { code: 'AA', color: '#06b6d4', icon: `<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>` },
    'JetStream': { code: 'JS', color: '#ec4899', icon: `<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>` },
    'Horizon Express': { code: 'HE', color: '#f59e0b', icon: `<path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="M2 12h20"/>` }
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    loadThemeSetting();
    loadBookingsFromStorage();
    setupRouting();
    setupAuthGate();
    setupThemeToggle();
    setupAirportAutocomplete();
    setupPassengerDropdown();
    setupSearchForm();
    setupFiltersAndSorting();
    setupBookingForm();
    setupModals();
    setupTrendingDestinations();

    // Set minimum date picker values to today
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('date-departure').min = today;
    const dateReturn = document.getElementById('date-return');
    if (dateReturn) dateReturn.min = today;
});

// ==========================================================================
// VIEW ROUTING & TABS
// ==========================================================================
function setupRouting() {
    const navBook = document.getElementById('nav-book');
    const navBookings = document.getElementById('nav-bookings');
    const logoBtn = document.getElementById('logo-btn');
    const btnResultsBack = document.getElementById('btn-results-back');
    const btnBookingBack = document.getElementById('btn-booking-back');
    const btnViewAllBookings = document.getElementById('btn-view-all-bookings');

    const navigateTo = (viewId) => {
        // Enforce login wall
        if (!state.user && viewId !== 'view-login') {
            viewId = 'view-login';
        }

        // Toggle view class active
        document.querySelectorAll('.app-view').forEach(view => {
            view.classList.remove('active');
        });
        
        const targetView = document.getElementById(viewId);
        if (targetView) {
            targetView.classList.add('active');
        }
        
        state.currentView = viewId;
        window.scrollTo({ top: 0, behavior: 'smooth' });

        // Update progress bar visibility
        const progressContainer = document.getElementById('progress-container');
        if (['view-results', 'view-booking', 'view-boarding-pass'].includes(viewId)) {
            progressContainer.style.display = 'block';
            updateProgressBar(viewId);
        } else {
            progressContainer.style.display = 'none';
        }

        // Update active nav button
        if (viewId === 'view-search' || viewId === 'view-results' || viewId === 'view-booking') {
            navBook.classList.add('active');
            navBookings.classList.remove('active');
        } else if (viewId === 'view-my-bookings') {
            navBook.classList.remove('active');
            navBookings.classList.add('active');
            renderBookingsDashboard();
        }
    };

    navBook.addEventListener('click', () => navigateTo('view-search'));
    logoBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (state.user) {
            navigateTo('view-search');
        } else {
            navigateTo('view-login');
        }
    });
    navBookings.addEventListener('click', () => navigateTo('view-my-bookings'));
    btnResultsBack.addEventListener('click', () => navigateTo('view-search'));
    btnBookingBack.addEventListener('click', () => navigateTo('view-results'));
    btnViewAllBookings.addEventListener('click', () => navigateTo('view-my-bookings'));

    // Export navigation function globally
    window.navigateToView = navigateTo;
}

function updateProgressBar(viewId) {
    const steps = document.querySelectorAll('.progress-steps .step');
    const lines = document.querySelectorAll('.progress-steps .step-line');
    
    steps.forEach(step => {
        step.classList.remove('active', 'completed');
    });
    lines.forEach(line => {
        line.classList.remove('completed');
    });

    if (viewId === 'view-results') {
        steps[0].classList.add('active');
    } else if (viewId === 'view-booking') {
        steps[0].classList.add('completed');
        lines[0].classList.add('completed');
        steps[1].classList.add('active');
    } else if (viewId === 'view-boarding-pass') {
        steps[0].classList.add('completed');
        lines[0].classList.add('completed');
        steps[1].classList.add('completed');
        lines[1].classList.add('completed');
        steps[2].classList.add('active');
    }
}

// ==========================================================================
// USER AUTHENTICATION & LOGIN GATE
// ==========================================================================
function setupAuthGate() {
    const loginForm = document.getElementById('login-form');
    const logoutBtn = document.getElementById('btn-logout');

    // Check localStorage for logged-in user credentials
    const savedUser = localStorage.getItem('skyflow_user');
    if (savedUser) {
        try {
            state.user = JSON.parse(savedUser);
            loginUserSession(state.user);
            window.navigateToView('view-search');
        } catch (e) {
            state.user = null;
            showLoginView();
        }
    } else {
        showLoginView();
    }

    // Login Form Submit
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const nameInput = document.getElementById('login-name').value.trim();
        const emailInput = document.getElementById('login-email').value.trim();

        if (nameInput && emailInput) {
            const userData = { name: nameInput, email: emailInput };
            localStorage.setItem('skyflow_user', JSON.stringify(userData));
            state.user = userData;
            
            loginUserSession(userData);
            window.navigateToView('view-search');
        }
    });

    // Logout Click
    logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('skyflow_user');
        state.user = null;
        showLoginView();
        window.navigateToView('view-login');
    });
}

function loginUserSession(userData) {
    const headerNav = document.getElementById('header-nav-menu');
    const headerProfile = document.getElementById('header-user-profile');
    const headerNameSpan = document.getElementById('header-profile-name');
    const headerAvatarDiv = document.getElementById('header-avatar');

    // Update fields
    headerNameSpan.textContent = userData.name;

    // Generate Initials
    const names = userData.name.split(' ');
    let initials = '';
    if (names.length > 0 && names[0]) initials += names[0][0].toUpperCase();
    if (names.length > 1 && names[1]) initials += names[1][0].toUpperCase();
    headerAvatarDiv.textContent = initials || '--';

    // Show elements
    headerNav.style.display = 'flex';
    headerProfile.style.display = 'flex';
}

function showLoginView() {
    const headerNav = document.getElementById('header-nav-menu');
    const headerProfile = document.getElementById('header-user-profile');

    // Hide elements
    headerNav.style.display = 'none';
    headerProfile.style.display = 'none';
    
    // Clear login inputs
    document.getElementById('login-name').value = '';
    document.getElementById('login-email').value = '';
}

// ==========================================================================
// LIGHT & DARK THEME TOGGLE
// ==========================================================================
function setupThemeToggle() {
    const themeBtn = document.getElementById('btn-theme-toggle');

    themeBtn.addEventListener('click', () => {
        const body = document.body;
        if (body.classList.contains('dark-theme')) {
            body.classList.remove('dark-theme');
            body.classList.add('light-theme');
            localStorage.setItem('skyflow_theme', 'light-theme');
        } else {
            body.classList.remove('light-theme');
            body.classList.add('dark-theme');
            localStorage.setItem('skyflow_theme', 'dark-theme');
        }
    });
}

function loadThemeSetting() {
    const savedTheme = localStorage.getItem('skyflow_theme');
    const body = document.body;

    if (savedTheme) {
        body.className = savedTheme;
    } else {
        body.className = 'dark-theme'; // Default
    }
}

// ==========================================================================
// AIRPORT AUTOCOMPLETE
// ==========================================================================
function setupAirportAutocomplete() {
    const fromInput = document.getElementById('airport-from');
    const toInput = document.getElementById('airport-to');
    const fromSuggest = document.getElementById('from-suggestions');
    const toSuggest = document.getElementById('to-suggestions');
    const swapBtn = document.getElementById('btn-swap-airports');

    const handleInput = (input, suggestionsBox) => {
        const value = input.value.toLowerCase().trim();
        if (value.length < 1) {
            suggestionsBox.style.display = 'none';
            return;
        }

        const filtered = airports.filter(a => 
            a.city.toLowerCase().includes(value) || 
            a.code.toLowerCase().includes(value) || 
            a.name.toLowerCase().includes(value)
        );

        if (filtered.length === 0) {
            suggestionsBox.style.display = 'none';
            return;
        }

        suggestionsBox.innerHTML = '';
        filtered.forEach(airport => {
            const div = document.createElement('div');
            div.className = 'suggestion-item';
            div.innerHTML = `
                <span class="suggest-city">${airport.city} (${airport.name})</span>
                <span class="suggest-code">${airport.code}</span>
            `;
            div.addEventListener('click', () => {
                input.value = `${airport.city}, ${airport.country} (${airport.code})`;
                input.dataset.airportCode = airport.code;
                suggestionsBox.style.display = 'none';
            });
            suggestionsBox.appendChild(div);
        });
        suggestionsBox.style.display = 'block';
    };

    fromInput.addEventListener('input', () => handleInput(fromInput, fromSuggest));
    toInput.addEventListener('input', () => handleInput(toInput, toSuggest));

    // Close suggestions on clicking outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#origin-container')) fromSuggest.style.display = 'none';
        if (!e.target.closest('#destination-container')) toSuggest.style.display = 'none';
    });

    // Swap Airports
    swapBtn.addEventListener('click', () => {
        const tempVal = fromInput.value;
        const tempCode = fromInput.dataset.airportCode;
        
        fromInput.value = toInput.value;
        fromInput.dataset.airportCode = toInput.dataset.airportCode;
        
        toInput.value = tempVal;
        toInput.dataset.airportCode = tempCode;
    });
}

function setupPassengerDropdown() {
    const trigger = document.getElementById('passenger-trigger');
    const dropdown = document.getElementById('passenger-dropdown');
    const closeBtn = document.getElementById('btn-dropdown-close');
    const summaryText = document.getElementById('passenger-summary-text');
    const tripTabs = document.querySelectorAll('.search-tab');
    const returnDateGroup = document.getElementById('return-date-group');
    const returnInput = document.getElementById('date-return');

    // Toggle Dropdown
    trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        trigger.parentElement.classList.toggle('open');
    });

    closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        trigger.parentElement.classList.remove('open');
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.dropdown-group')) {
            trigger.parentElement.classList.remove('open');
        }
    });

    // Prevent closing when clicking inside dropdown content
    dropdown.addEventListener('click', (e) => e.stopPropagation());

    // Counter Plus/Minus
    const updateSummary = () => {
        const adults = state.searchParams.passengers.adults;
        const children = state.searchParams.passengers.children;
        const infants = state.searchParams.passengers.infants;
        
        let cabin = 'Economy';
        const checkedCabin = document.querySelector('input[name="cabin-class"]:checked');
        if (checkedCabin) cabin = checkedCabin.value;
        state.searchParams.cabinClass = cabin;

        let total = adults + children + infants;
        let pLabel = total === 1 ? 'Traveler' : 'Travelers';
        summaryText.textContent = `${total} ${pLabel}, ${cabin}`;
    };

    document.querySelectorAll('.picker-controls').forEach(control => {
        const minusBtn = control.querySelector('.btn-picker-minus');
        const plusBtn = control.querySelector('.btn-picker-plus');
        const valueSpan = control.querySelector('.picker-value');
        const type = minusBtn.dataset.type;

        minusBtn.addEventListener('click', () => {
            let current = state.searchParams.passengers[type];
            if (type === 'adults' && current <= 1) return; // Must have at least 1 adult
            if (current <= 0) return;

            current--;
            state.searchParams.passengers[type] = current;
            valueSpan.textContent = current;
            updateSummary();
        });

        plusBtn.addEventListener('click', () => {
            let current = state.searchParams.passengers[type];
            const total = state.searchParams.passengers.adults + state.searchParams.passengers.children + state.searchParams.passengers.infants;
            if (total >= 9) return; // Limit to 9 travelers total

            current++;
            state.searchParams.passengers[type] = current;
            valueSpan.textContent = current;
            updateSummary();
        });
    });

    // Cabin class change
    document.querySelectorAll('input[name="cabin-class"]').forEach(radio => {
        radio.addEventListener('change', updateSummary);
    });

    // Trip Type switcher (Round Trip / One Way)
    tripTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tripTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            
            const type = tab.dataset.trip;
            state.searchParams.tripType = type;

            if (type === 'one-way') {
                returnDateGroup.style.opacity = '0.5';
                returnInput.disabled = true;
                returnInput.required = false;
                returnInput.value = '';
            } else {
                returnDateGroup.style.opacity = '1';
                returnInput.disabled = false;
                returnInput.required = true;
            }
        });
    });
}

function setupTrendingDestinations() {
    document.querySelectorAll('.dest-card').forEach(card => {
        card.addEventListener('click', () => {
            const toVal = card.dataset.to;
            const fromInput = document.getElementById('airport-from');
            const toInput = document.getElementById('airport-to');

            // Default origin to JFK if empty
            if (!fromInput.value) {
                fromInput.value = "New York, United States (JFK)";
                fromInput.dataset.airportCode = "JFK";
            }

            toInput.value = toVal;
            toInput.dataset.airportCode = toVal.match(/\(([^)]+)\)/)[1];

            // Set dynamic date (tomorrow)
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            document.getElementById('date-departure').value = tomorrow.toISOString().split('T')[0];

            if (state.searchParams.tripType === 'round-trip') {
                const nextWeek = new Date();
                nextWeek.setDate(nextWeek.getDate() + 8);
                document.getElementById('date-return').value = nextWeek.toISOString().split('T')[0];
            }

            // Scroll to search form
            document.querySelector('.search-panel').scrollIntoView({ behavior: 'smooth' });
        });
    });
}

// ==========================================================================
// SEARCH SUBMISSION & MOCK DATA GENERATOR
// ==========================================================================
function setupSearchForm() {
    const form = document.getElementById('search-form');
    
    form.addEventListener('submit', (e) => {
        e.preventDefault();

        const fromInput = document.getElementById('airport-from');
        const toInput = document.getElementById('airport-to');
        const depInput = document.getElementById('date-departure');
        const retInput = document.getElementById('date-return');

        // Capture values
        state.searchParams.from = {
            name: fromInput.value,
            code: fromInput.dataset.airportCode || 'JFK'
        };
        state.searchParams.to = {
            name: toInput.value,
            code: toInput.dataset.airportCode || 'LHR'
        };
        state.searchParams.departureDate = depInput.value;
        state.searchParams.returnDate = retInput.value;

        // Date sanity checks
        if (state.searchParams.tripType === 'round-trip' && state.searchParams.returnDate < state.searchParams.departureDate) {
            alert("Return date must be after departure date!");
            return;
        }

        // Generate Mock Flights
        generateMockFlights(state.searchParams);

        // Render Summary
        document.getElementById('summary-route').textContent = `${state.searchParams.from.code} ➔ ${state.searchParams.to.code}`;
        const totalPass = state.searchParams.passengers.adults + state.searchParams.passengers.children + state.searchParams.passengers.infants;
        const passLabel = totalPass === 1 ? 'Traveler' : 'Travelers';
        const tripLabel = state.searchParams.tripType === 'round-trip' ? 'Round Trip' : 'One Way';
        document.getElementById('summary-details').textContent = `${tripLabel} • ${totalPass} ${passLabel} • ${state.searchParams.cabinClass}`;

        // Reset Filters and Render Results
        resetFilters();
        renderFlights();

        // Switch to Results
        window.navigateToView('view-results');
    });
}

function generateMockFlights(params) {
    const flightsList = [];
    const carriersList = Object.keys(carriers);
    
    // Class multi: Economy=1x, Premium Eco=1.4x, Business=2.5x, First=4.5x
    let classMultiplier = 1.0;
    if (params.cabinClass === 'Premium Economy') classMultiplier = 1.4;
    else if (params.cabinClass === 'Business') classMultiplier = 2.5;
    else if (params.cabinClass === 'First Class') classMultiplier = 4.5;

    // Distance pricing factor based on characters distance
    let originCode = params.from.code;
    let destCode = params.to.code;
    let routeDistanceScore = Math.abs(originCode.charCodeAt(0) - destCode.charCodeAt(0)) * 6 + 250; 

    // Generate 8-12 flights
    const numFlights = Math.floor(Math.random() * 5) + 8;
    for (let i = 0; i < numFlights; i++) {
        const carrier = carriersList[Math.floor(Math.random() * carriersList.length)];
        const departureHour = 6 + Math.floor(Math.random() * 16); // 06:00 to 22:00
        const departureMinute = Math.random() < 0.5 ? '00' : '30';
        
        const durationHours = Math.floor(Math.random() * 6) + 3; // 3 to 9 hours
        const durationMinutes = Math.floor(Math.random() * 4) * 15; // 0, 15, 30, 45 minutes
        
        const stops = Math.random() < 0.4 ? 0 : (Math.random() < 0.75 ? 1 : 2);
        
        // Base Price computation
        let price = Math.round((routeDistanceScore + (i * 25) - (stops * 60)) * classMultiplier);
        if (price < 120) price = 120; // safety baseline

        // Times
        const depTime = `${departureHour.toString().padStart(2, '0')}:${departureMinute}`;
        let arrHour = (departureHour + durationHours) % 24;
        let arrMin = (parseInt(departureMinute) + durationMinutes) % 60;
        const arrTime = `${arrHour.toString().padStart(2, '0')}:${arrMin.toString().padStart(2, '0')}`;

        flightsList.push({
            id: `FL-${1000 + i}`,
            carrier: carrier,
            flightNum: `${carriers[carrier].code}-${Math.floor(Math.random() * 900) + 100}`,
            fromCode: originCode,
            fromName: params.from.name,
            toCode: destCode,
            toName: params.to.name,
            departureTime: depTime,
            arrivalTime: arrTime,
            duration: `${durationHours}h ${durationMinutes}m`,
            durationVal: durationHours * 60 + durationMinutes, // duration in mins for sort
            stops: stops,
            price: price,
            cabinClass: params.cabinClass
        });
    }

    state.flights = flightsList;
}

// ==========================================================================
// FILTERS AND SORTING ENGINE
// ==========================================================================
function setupFiltersAndSorting() {
    const clearBtn = document.getElementById('btn-clear-filters');
    const priceSlider = document.getElementById('price-slider');
    const priceVal = document.getElementById('price-slider-val');
    const sortSelect = document.getElementById('select-sort');

    // Render Airline Filters Checkboxes dynamically
    const renderAirlineCheckboxes = () => {
        const container = document.getElementById('airlines-filter-container');
        container.innerHTML = '';

        Object.keys(carriers).forEach(carrier => {
            const label = document.createElement('label');
            label.className = 'filter-checkbox';
            label.innerHTML = `
                <input type="checkbox" class="airline-check" value="${carrier}" checked>
                <span>${carrier}</span>
            `;
            label.querySelector('input').addEventListener('change', filterAndSortFlights);
            container.appendChild(label);
        });
    };
    renderAirlineCheckboxes();

    // Slider
    priceSlider.addEventListener('input', () => {
        priceVal.textContent = `$${priceSlider.value}`;
        filterAndSortFlights();
    });

    // Time Slots
    document.querySelectorAll('.btn-time-slot').forEach(btn => {
        btn.addEventListener('click', () => {
            btn.classList.toggle('active');
            filterAndSortFlights();
        });
    });

    // Checkboxes for stops
    document.getElementById('stop-nonstop').addEventListener('change', filterAndSortFlights);
    document.getElementById('stop-1stop').addEventListener('change', filterAndSortFlights);
    document.getElementById('stop-2stop').addEventListener('change', filterAndSortFlights);

    // Sorting
    sortSelect.addEventListener('change', filterAndSortFlights);

    // Clear filters
    clearBtn.addEventListener('click', () => {
        resetFilters();
        filterAndSortFlights();
    });
}

function resetFilters() {
    document.getElementById('stop-nonstop').checked = true;
    document.getElementById('stop-1stop').checked = true;
    document.getElementById('stop-2stop').checked = true;

    // Check all airlines
    document.querySelectorAll('.airline-check').forEach(chk => chk.checked = true);

    // Reset Price
    const maxPrice = Math.max(...state.flights.map(f => f.price), 1500);
    const priceSlider = document.getElementById('price-slider');
    priceSlider.max = maxPrice;
    priceSlider.value = maxPrice;
    document.getElementById('price-slider-val').textContent = `$${maxPrice}`;

    // Reset Time slots
    document.querySelectorAll('.btn-time-slot').forEach(btn => btn.classList.remove('active'));

    // Sort select
    document.getElementById('select-sort').value = 'price-low';
}

function filterAndSortFlights() {
    const nonStopChecked = document.getElementById('stop-nonstop').checked;
    const oneStopChecked = document.getElementById('stop-1stop').checked;
    const twoStopChecked = document.getElementById('stop-2stop').checked;
    const maxPrice = parseInt(document.getElementById('price-slider').value);
    
    // Checked Airlines
    const checkedAirlines = Array.from(document.querySelectorAll('.airline-check:checked')).map(c => c.value);

    // Selected Time Slots
    const selectedTimes = Array.from(document.querySelectorAll('.btn-time-slot.active')).map(btn => btn.dataset.time);

    let filtered = state.flights.filter(flight => {
        // Stops Filter
        if (flight.stops === 0 && !nonStopChecked) return false;
        if (flight.stops === 1 && !oneStopChecked) return false;
        if (flight.stops >= 2 && !twoStopChecked) return false;

        // Price Filter
        if (flight.price > maxPrice) return false;

        // Airline Filter
        if (!checkedAirlines.includes(flight.carrier)) return false;

        // Time Filter
        if (selectedTimes.length > 0) {
            const hour = parseInt(flight.departureTime.split(':')[0]);
            let matchesTime = false;
            
            if (selectedTimes.includes('morning') && hour >= 6 && hour < 12) matchesTime = true;
            if (selectedTimes.includes('afternoon') && hour >= 12 && hour < 18) matchesTime = true;
            if (selectedTimes.includes('evening') && hour >= 18 && hour <= 24) matchesTime = true;

            if (!matchesTime) return false;
        }

        return true;
    });

    // Sorting
    const sortVal = document.getElementById('select-sort').value;
    if (sortVal === 'price-low') {
        filtered.sort((a, b) => a.price - b.price);
    } else if (sortVal === 'duration-low') {
        filtered.sort((a, b) => a.durationVal - b.durationVal);
    } else if (sortVal === 'time-early') {
        filtered.sort((a, b) => {
            const valA = parseInt(a.departureTime.replace(':', ''));
            const valB = parseInt(b.departureTime.replace(':', ''));
            return valA - valB;
        });
    }

    renderFlights(filtered);
}

function renderFlights(flightsToRender = state.flights) {
    const listContainer = document.getElementById('flights-list-container');
    const resultsCount = document.getElementById('results-count');
    
    listContainer.innerHTML = '';
    resultsCount.textContent = `Available Flights (${flightsToRender.length})`;

    if (flightsToRender.length === 0) {
        listContainer.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="8" y1="12" x2="16" y2="12"></line></svg>
                <h3>No Flights Found</h3>
                <p>Try adjustments to your filters or search boundaries.</p>
            </div>
        `;
        return;
    }

    flightsToRender.forEach(flight => {
        const carrierObj = carriers[flight.carrier];
        
        let stopsText = "Non-stop";
        let stopsClass = "nonstop";
        if (flight.stops === 1) {
            stopsText = "1 Stop";
            stopsClass = "stops-count";
        } else if (flight.stops > 1) {
            stopsText = `${flight.stops} Stops`;
            stopsClass = "stops-count";
        }

        const card = document.createElement('div');
        card.className = 'flight-card card-glass';
        card.innerHTML = `
            <div class="airline-info">
                <div class="carrier-logo">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5">${carrierObj.icon}</svg>
                </div>
                <div class="airline-details">
                    <span class="airline-name">${flight.carrier}</span>
                    <span class="flight-number">${flight.flightNum}</span>
                </div>
            </div>
            
            <div class="flight-timeline-container">
                <div class="time-box">
                    <span class="time">${flight.departureTime}</span>
                    <span class="airport-code">${flight.fromCode}</span>
                </div>
                
                <div class="path-visualizer">
                    <span class="duration">${flight.duration}</span>
                    <div class="timeline-line">
                        <span class="timeline-dot start"></span>
                        <svg class="timeline-plane" viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3-1 3 1v-1.5L14 19v-5.5l8 2.5z"/></svg>
                        <span class="timeline-dot end"></span>
                    </div>
                    <span class="stops-label ${stopsClass}">${stopsText}</span>
                </div>
                
                <div class="time-box">
                    <span class="time">${flight.arrivalTime}</span>
                    <span class="airport-code">${flight.toCode}</span>
                </div>
            </div>
            
            <div class="price-action-box">
                <span class="card-price">$${flight.price}</span>
                <span class="price-sub">per passenger</span>
                <button class="btn-primary btn-select-flight" data-id="${flight.id}">Select</button>
            </div>
        `;

        card.querySelector('.btn-select-flight').addEventListener('click', () => {
            selectFlightForBooking(flight);
        });

        listContainer.appendChild(card);
    });
}

// ==========================================================================
// PASSENGER FORM & SEAT MAP SELECTION
// ==========================================================================
function selectFlightForBooking(flight) {
    state.selectedFlight = flight;
    state.selectedSeats = []; // Reset selected seats

    // Render selected flight card mini summary
    const summaryBox = document.getElementById('selected-flight-mini');
    const carrierObj = carriers[flight.carrier];
    summaryBox.innerHTML = `
        <div class="airline-info">
            <div class="carrier-logo">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5">${carrierObj.icon}</svg>
            </div>
            <div class="airline-details">
                <span class="airline-name" style="font-size:12px;">${flight.carrier} • ${flight.flightNum}</span>
            </div>
        </div>
        <div class="route-details" style="font-size: 13px; font-weight:700;">
            <span>${flight.fromCode} ➔ ${flight.toCode}</span>
            <span style="color:var(--text-muted); font-weight:400; font-size:11px;">(${flight.departureTime} - ${flight.arrivalTime})</span>
        </div>
        <div style="font-weight:800; color:var(--primary)">$${flight.price}</div>
    `;

    // Generate Passenger inputs
    generatePassengerFormInputs();

    // Render Seat Map
    generateSeatMap();

    // Trigger prices update
    updateSeatBookingSummary();

    // Navigate to Booking Screen
    window.navigateToView('view-booking');
}

function generatePassengerFormInputs() {
    const container = document.getElementById('passenger-inputs-container');
    container.innerHTML = '';

    const adults = state.searchParams.passengers.adults;
    const children = state.searchParams.passengers.children;
    const infants = state.searchParams.passengers.infants;

    let idx = 1;

    // Split logged-in user name to attempt prefilling first/last names for traveler 1
    let primaryFirstName = '';
    let primaryLastName = '';
    if (state.user) {
        const parts = state.user.name.trim().split(' ');
        if (parts.length > 0) primaryFirstName = parts[0];
        if (parts.length > 1) primaryLastName = parts.slice(1).join(' ');
    }

    const createFormSection = (passengerNum, typeLabel) => {
        const isPrimary = (passengerNum === 1);
        const fNameVal = isPrimary ? primaryFirstName : '';
        const lNameVal = isPrimary ? primaryLastName : '';

        const div = document.createElement('div');
        div.className = 'passenger-section';
        div.innerHTML = `
            <div class="passenger-header">Passenger ${passengerNum} (${typeLabel}) ${isPrimary ? '(You)' : ''}</div>
            <div class="form-row">
                <div class="form-group">
                    <label>First Name</label>
                    <input type="text" class="p-first-name" required value="${fNameVal}" placeholder="First Name as in passport">
                </div>
                <div class="form-group">
                    <label>Last Name</label>
                    <input type="text" class="p-last-name" required value="${lNameVal}" placeholder="Last Name as in passport">
                </div>
            </div>
            <div class="form-row" style="margin-top: 14px;">
                <div class="form-group">
                    <label>Date of Birth</label>
                    <input type="date" class="p-dob" required>
                </div>
                <div class="form-group">
                    <label>Gender</label>
                    <div class="cabin-classes" style="grid-template-columns: repeat(3, 1fr);">
                        <label class="cabin-option">
                            <input type="radio" name="gender-${passengerNum}" value="Male" checked>
                            <span>Male</span>
                        </label>
                        <label class="cabin-option">
                            <input type="radio" name="gender-${passengerNum}" value="Female">
                            <span>Female</span>
                        </label>
                        <label class="cabin-option">
                            <input type="radio" name="gender-${passengerNum}" value="Other">
                            <span>Other</span>
                        </label>
                    </div>
                </div>
            </div>
        `;
        container.appendChild(div);
    };

    for (let i = 0; i < adults; i++) createFormSection(idx++, 'Adult');
    for (let i = 0; i < children; i++) createFormSection(idx++, 'Child');
    for (let i = 0; i < infants; i++) createFormSection(idx++, 'Infant');

    // Prefill contact details
    if (state.user) {
        document.getElementById('contact-email').value = state.user.email;
    }
}

function generateSeatMap() {
    const gridContainer = document.getElementById('seat-grid-container');
    gridContainer.innerHTML = '';

    // Standard single aisle structure: 6 columns + 1 aisle in the middle = 7 cells per row
    // Columns: A B C [Aisle] D E F
    // Seat configuration: Rows 1 to 20
    const columns = ['A', 'B', 'C', 'AISLE', 'D', 'E', 'F'];
    const totalRows = 20;

    // Render Aisle tags / Column Labels first
    columns.forEach(col => {
        const cell = document.createElement('div');
        cell.className = 'seat-grid-cell';
        if (col !== 'AISLE') {
            cell.innerHTML = `<span class="aisle-label">${col}</span>`;
        }
        gridContainer.appendChild(cell);
    });

    // Generate Rows
    for (let row = 1; row <= totalRows; row++) {
        const isExitRow = (row === 12);
        const isPremiumRow = (row <= 4 || isExitRow); // Rows 1-4 are premium/business rows, exit row has extra legroom

        columns.forEach((col, colIdx) => {
            const cell = document.createElement('div');
            cell.className = 'seat-grid-cell';

            if (col === 'AISLE') {
                // Aisle row indicator
                cell.innerHTML = `<span class="row-num">${row}</span>`;
            } else {
                // Plane seat button
                const seatNum = `${row}${col}`;
                const seatBtn = document.createElement('button');
                seatBtn.type = 'button';
                seatBtn.className = 'plane-seat';
                seatBtn.dataset.seatNum = seatNum;
                seatBtn.textContent = seatNum;

                if (isPremiumRow) {
                    seatBtn.classList.add('premium');
                }

                // Random occupied seats
                const seedVal = parseInt(state.selectedFlight.id.replace('FL-', '')) + row * colIdx;
                const isOccupied = (seedVal % 5 === 0) || (seedVal % 7 === 0);

                if (isOccupied) {
                    seatBtn.classList.add('occupied');
                    seatBtn.disabled = true;
                } else {
                    seatBtn.addEventListener('click', () => handleSeatClick(seatBtn, seatNum));
                }

                cell.appendChild(seatBtn);
            }

            gridContainer.appendChild(cell);
        });
    }
}

function handleSeatClick(btn, seatNum) {
    const totalRequiredSeats = state.searchParams.passengers.adults + state.searchParams.passengers.children + state.searchParams.passengers.infants;
    
    // Check if seat is already selected
    if (state.selectedSeats.includes(seatNum)) {
        // Deselect
        state.selectedSeats = state.selectedSeats.filter(s => s !== seatNum);
        btn.classList.remove('selected');
    } else {
        // Select seat
        if (state.selectedSeats.length >= totalRequiredSeats) {
            // Remove first selected seat to make space
            const seatToRemove = state.selectedSeats.shift();
            const matchingBtn = document.querySelector(`.plane-seat[data-seat-num="${seatToRemove}"]`);
            if (matchingBtn) {
                matchingBtn.classList.remove('selected');
            }
        }

        state.selectedSeats.push(seatNum);
        btn.classList.add('selected');
    }

    updateSeatBookingSummary();
}

function updateSeatBookingSummary() {
    const badge = document.getElementById('selected-seats-badge');
    const baseSpan = document.getElementById('summary-base-price');
    const upgradeSpan = document.getElementById('summary-seat-upgrades');
    const taxSpan = document.getElementById('summary-taxes');
    const totalSpan = document.getElementById('summary-total-price');

    const totalRequiredSeats = state.searchParams.passengers.adults + state.searchParams.passengers.children + state.searchParams.passengers.infants;

    // Selected Seats rendering
    if (state.selectedSeats.length > 0) {
        badge.textContent = state.selectedSeats.join(', ');
    } else {
        badge.textContent = 'None';
    }

    // Guide instructions for booking seats
    const helpLabel = document.getElementById('seat-passenger-select-help');
    if (state.selectedSeats.length < totalRequiredSeats) {
        helpLabel.textContent = `Passenger ${state.selectedSeats.length + 1}: Select a seat`;
        helpLabel.style.color = 'var(--warning)';
    } else {
        helpLabel.textContent = 'All seats selected! Ready to check out.';
        helpLabel.style.color = 'var(--success)';
    }

    // Pricing calculation
    const basePrice = state.selectedFlight.price;
    const baseTotal = basePrice * totalRequiredSeats;

    let upgradesTotal = 0;
    state.selectedSeats.forEach(seat => {
        const row = parseInt(seat);
        if (row <= 4 || row === 12) {
            upgradesTotal += 50;
        }
    });

    const taxes = Math.round(baseTotal * 0.12); // 12% flat tax
    const overallTotal = baseTotal + upgradesTotal + taxes;

    // Render
    baseSpan.textContent = `$${baseTotal.toFixed(2)}`;
    upgradeSpan.textContent = `$${upgradesTotal.toFixed(2)}`;
    taxSpan.textContent = `$${taxes.toFixed(2)}`;
    totalSpan.textContent = `$${overallTotal.toFixed(2)}`;

    // Store calculated totals in state
    state.currentCalculatedPricing = {
        base: baseTotal,
        upgrades: upgradesTotal,
        taxes: taxes,
        total: overallTotal
    };
}

function setupBookingForm() {
    const confirmBtn = document.getElementById('btn-confirm-booking');

    confirmBtn.addEventListener('click', (e) => {
        e.preventDefault();

        // 1. Validation: Form fields
        const form = document.getElementById('passenger-form');
        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        // 2. Validation: Seats selected
        const totalRequiredSeats = state.searchParams.passengers.adults + state.searchParams.passengers.children + state.searchParams.passengers.infants;
        if (state.selectedSeats.length < totalRequiredSeats) {
            alert(`Please select seats for all ${totalRequiredSeats} passengers on the flight map.`);
            return;
        }

        // Save Booking
        processBookingConfirmation();
    });
}

// ==========================================================================
// BOOKING DATABASE & LOCALSTORAGE
// ==========================================================================
function processBookingConfirmation() {
    const refCode = generateRandomRef();
    
    // Read Passengers
    const passengerData = [];
    const firstNames = document.querySelectorAll('.p-first-name');
    const lastNames = document.querySelectorAll('.p-last-name');
    const dobs = document.querySelectorAll('.p-dob');
    
    const adults = state.searchParams.passengers.adults;
    const children = state.searchParams.passengers.children;
    const infants = state.searchParams.passengers.infants;

    const totalPassCount = adults + children + infants;

    for (let i = 0; i < totalPassCount; i++) {
        let gender = 'Male';
        const checkedGender = document.querySelector(`input[name="gender-${i+1}"]:checked`);
        if (checkedGender) gender = checkedGender.value;

        passengerData.push({
            firstName: firstNames[i].value.trim(),
            lastName: lastNames[i].value.trim(),
            dob: dobs[i].value,
            gender: gender,
            seat: state.selectedSeats[i]
        });
    }

    const contactEmail = document.getElementById('contact-email').value.trim();
    const contactPhone = document.getElementById('contact-phone').value.trim();

    // Construct Booking Object
    const newBooking = {
        reference: refCode,
        bookingDate: new Date().toISOString().split('T')[0],
        flight: state.selectedFlight,
        tripType: state.searchParams.tripType,
        cabinClass: state.searchParams.cabinClass,
        passengers: passengerData,
        pricing: state.currentCalculatedPricing,
        contact: { email: contactEmail, phone: contactPhone },
        status: 'upcoming'
    };

    // Add to state and save
    state.bookings.unshift(newBooking);
    saveBookingsToStorage();
    updateBookingsBadge();

    // Render Boarding Passes
    renderBoardingPasses(newBooking);

    // Switch View
    window.navigateToView('view-boarding-pass');
}

function loadBookingsFromStorage() {
    const data = localStorage.getItem('skyflow_bookings');
    if (data) {
        try {
            state.bookings = JSON.parse(data);
        } catch (e) {
            state.bookings = [];
        }
    }
    updateBookingsBadge();
}

function saveBookingsToStorage() {
    localStorage.setItem('skyflow_bookings', JSON.stringify(state.bookings));
}

function updateBookingsBadge() {
    const badge = document.getElementById('bookings-count');
    const upcomingCount = state.bookings.filter(b => b.status === 'upcoming').length;

    if (upcomingCount > 0) {
        badge.textContent = upcomingCount;
        badge.style.display = 'inline-block';
    } else {
        badge.style.display = 'none';
    }
}

function generateRandomRef() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// ==========================================================================
// BOARDING PASS RENDERER
// ==========================================================================
function renderBoardingPasses(booking) {
    const container = document.getElementById('boarding-pass-wrap-container');
    container.innerHTML = '';

    booking.passengers.forEach((passenger, idx) => {
        const carrierObj = carriers[booking.flight.carrier];
        const randomGate = ['A15', 'B08', 'C24', 'E02', 'F11'][Math.floor(Math.random() * 5)];
        
        // Boarding time is 45 mins before flight
        const depParts = booking.flight.departureTime.split(':');
        let depMin = parseInt(depParts[0]) * 60 + parseInt(depParts[1]);
        let boardMin = (depMin - 45 + 1440) % 1440;
        let boardHourStr = Math.floor(boardMin / 60).toString().padStart(2, '0');
        let boardMinStr = (boardMin % 60).toString().padStart(2, '0');
        const boardingTime = `${boardHourStr}:${boardMinStr}`;

        const pass = document.createElement('div');
        pass.className = 'boarding-pass';
        pass.innerHTML = `
            <!-- Ticket Main Section -->
            <div class="ticket-main">
                <div class="ticket-header">
                    <div class="ticket-logo">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" class="logo-icon">${carrierObj.icon}</svg>
                        <span>Sky<span class="logo-accent">Flow</span> Boarding Pass</span>
                    </div>
                    <span class="ticket-class-tag">${booking.cabinClass}</span>
                </div>
                
                <div class="ticket-route">
                    <div class="route-airport">
                        <span class="airport-large">${booking.flight.fromCode}</span>
                        <span class="airport-name-sub">${booking.flight.fromName.split('(')[0]}</span>
                    </div>
                    
                    <div class="route-decor">
                        <div class="route-decor-line"></div>
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3-1 3 1v-1.5L14 19v-5.5l8 2.5z"/></svg>
                    </div>
                    
                    <div class="route-airport right">
                        <span class="airport-large">${booking.flight.toCode}</span>
                        <span class="airport-name-sub">${booking.flight.toName.split('(')[0]}</span>
                    </div>
                </div>
                
                <div class="ticket-details-grid">
                    <div class="detail-block">
                        <span class="label">Passenger</span>
                        <span class="val">${passenger.firstName} ${passenger.lastName}</span>
                    </div>
                    <div class="detail-block">
                        <span class="label">Flight</span>
                        <span class="val">${booking.flight.flightNum}</span>
                    </div>
                    <div class="detail-block">
                        <span class="label">Gate</span>
                        <span class="val">${randomGate}</span>
                    </div>
                    <span class="detail-block">
                        <span class="label">Seat</span>
                        <span class="val" style="color:var(--primary); font-weight:700;">${passenger.seat}</span>
                    </span>
                    <div class="detail-block" style="margin-top: 10px;">
                        <span class="label">Boarding Time</span>
                        <span class="val" style="color:var(--warning);">${boardingTime}</span>
                    </div>
                    <div class="detail-block" style="margin-top: 10px;">
                        <span class="label">Departure</span>
                        <span class="val">${booking.flight.departureTime}</span>
                    </div>
                    <div class="detail-block" style="margin-top: 10px;">
                        <span class="label">Date</span>
                        <span class="val">${booking.flight.departureTime ? booking.flight.departureTime : 'Upcoming'}</span>
                    </div>
                    <div class="detail-block" style="margin-top: 10px;">
                        <span class="label">Booking Ref</span>
                        <span class="val">${booking.reference}</span>
                    </div>
                </div>
            </div>
            
            <!-- Ticket Stub Section -->
            <div class="ticket-stub">
                <div class="stub-header">
                    <span class="stub-route">${booking.flight.fromCode} ➔ ${booking.flight.toCode}</span>
                    <span class="stub-flight-num">${booking.flight.flightNum}</span>
                </div>
                
                <div class="stub-passenger">
                    <div class="name">${passenger.firstName} ${passenger.lastName}</div>
                    <div class="seat">Seat ${passenger.seat} | ${booking.cabinClass}</div>
                </div>
                
                <div class="stub-details">
                    <div class="detail-block">
                        <span class="label">Gate</span>
                        <span class="val" style="font-size:12px;">${randomGate}</span>
                    </div>
                    <div class="detail-block">
                        <span class="label">Board</span>
                        <span class="val" style="font-size:12px;">${boardingTime}</span>
                    </div>
                </div>
                
                <div class="barcode-box">
                    <div class="barcode"></div>
                    <span class="barcode-text">${booking.reference}-${idx+1}</span>
                </div>
            </div>
        `;
        container.appendChild(pass);
    });

    // Setup Print Button action
    document.getElementById('btn-print-tickets').onclick = () => {
        window.print();
    };
}

// ==========================================================================
// MY BOOKINGS DASHBOARD RENDERER
// ==========================================================================
function renderBookingsDashboard() {
    const listContainer = document.getElementById('bookings-list-container');
    const tabs = document.querySelectorAll('.dashboard-tabs .dash-tab');
    
    // Detect active tab
    const activeTabBtn = document.querySelector('.dashboard-tabs .dash-tab.active');
    const mode = activeTabBtn ? activeTabBtn.dataset.tab : 'active';

    listContainer.innerHTML = '';

    // Filter upcoming vs past bookings based on dates
    const todayStr = new Date().toISOString().split('T')[0];
    
    let filteredBookings = [];
    if (mode === 'active') {
        filteredBookings = state.bookings.filter(b => b.status === 'upcoming');
    } else {
        filteredBookings = state.bookings.filter(b => b.status === 'cancelled' || b.status === 'past');
    }

    if (filteredBookings.length === 0) {
        listContainer.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
                <h3>No Bookings Displayed</h3>
                <p>You don't have any bookings in this folder.</p>
                ${mode === 'active' ? `<button class="btn-primary" onclick="window.navigateToView('view-search')">Book a Flight Now</button>` : ''}
            </div>
        `;
        return;
    }

    filteredBookings.forEach(booking => {
        const flight = booking.flight;
        const carrierObj = carriers[flight.carrier];
        const statusText = booking.status === 'cancelled' ? 'Cancelled' : 'Confirmed';
        const statusClass = booking.status === 'cancelled' ? 'past' : 'upcoming';

        const card = document.createElement('div');
        card.className = 'booked-card card-glass';
        card.innerHTML = `
            <div class="booked-card-header">
                <span class="booking-ref">Reference: <span>${booking.reference}</span></span>
                <span class="booking-status-badge ${statusClass}">${statusText}</span>
            </div>
            <div class="booked-card-body">
                <div class="booked-flight-details">
                    <div class="booked-route">
                        <span>${flight.fromCode}</span>
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                        <span>${flight.toCode}</span>
                        <span style="font-size:12px; font-weight:400; color:var(--text-muted); margin-left: 10px;">
                            ${flight.carrier} • ${flight.flightNum}
                        </span>
                    </div>
                    
                    <div class="booked-meta-grid">
                        <div class="meta-item">
                            <span class="label">Date</span>
                            <span class="val">${booking.bookingDate}</span>
                        </div>
                        <div class="meta-item">
                            <span class="label">Seats</span>
                            <span class="val">${booking.passengers.map(p => p.seat).join(', ')}</span>
                        </div>
                        <div class="meta-item">
                            <span class="label">Total Paid</span>
                            <span class="val" style="color:var(--primary)">$${booking.pricing.total.toFixed(2)}</span>
                        </div>
                    </div>
                </div>
                
                <div class="booked-actions">
                    ${booking.status === 'upcoming' ? `
                        <button class="btn-primary btn-view-pass" data-ref="${booking.reference}">View Passes</button>
                        <button class="btn-secondary btn-cancel-flight" data-ref="${booking.reference}" style="color:var(--danger); border-color:rgba(239, 68, 68, 0.2);">Cancel Flight</button>
                    ` : `
                        <span style="color:var(--text-muted); font-size:12px; font-weight:600;">Trip completed / cancelled</span>
                    `}
                </div>
            </div>
        `;

        // Action attachments
        if (booking.status === 'upcoming') {
            card.querySelector('.btn-view-pass').addEventListener('click', () => {
                renderBoardingPasses(booking);
                window.navigateToView('view-boarding-pass');
            });

            card.querySelector('.btn-cancel-flight').addEventListener('click', () => {
                openCancelBookingModal(booking.reference);
            });
        }

        listContainer.appendChild(card);
    });

    // Setup Tabs listeners
    tabs.forEach(tab => {
        tab.onclick = () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            renderBookingsDashboard();
        };
    });
}

// ==========================================================================
// MODALS & HELPERS
// ==========================================================================
function setupModals() {
    const overlay = document.getElementById('modal-overlay');
    const closeBtn = document.getElementById('btn-cancel-modal-close');
    const confirmBtn = document.getElementById('btn-cancel-modal-confirm');

    const closeModal = () => {
        overlay.classList.remove('active');
        state.bookingToDelete = null;
    };

    closeBtn.addEventListener('click', closeModal);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal();
    });

    confirmBtn.addEventListener('click', () => {
        if (state.bookingToDelete) {
            // Cancel booking
            state.bookings = state.bookings.map(b => {
                if (b.reference === state.bookingToDelete) {
                    return { ...b, status: 'cancelled' };
                }
                return b;
            });
            saveBookingsToStorage();
            updateBookingsBadge();
            closeModal();
            renderBookingsDashboard();
        }
    });
}

function openCancelBookingModal(refCode) {
    state.bookingToDelete = refCode;
    const overlay = document.getElementById('modal-overlay');
    overlay.classList.add('active');
}