// Fills in every element that has a base64 data-address with a mailto link.
window.addEventListener('DOMContentLoaded', function() {
  document.querySelectorAll('[data-address]').forEach(function(element) {
    var address = atob(element.getAttribute('data-address'));
    var link = document.createElement('a');
    link.textContent = address;
    link.href = 'mailto:' + address;
    element.appendChild(link);
  });
});
