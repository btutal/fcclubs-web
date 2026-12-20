const year = document.querySelector('footer [data-copyright-year]');

if (year) {
    const firstYear = Number(year.textContent);

    function updateYear() {
        const currentYear = new Date().getFullYear();
        year.textContent = currentYear > firstYear ? `${firstYear}–${currentYear}` : String(firstYear);
    }

    updateYear();
    window.addEventListener('pageshow', updateYear);
    document.addEventListener('visibilitychange', updateYear);
}
