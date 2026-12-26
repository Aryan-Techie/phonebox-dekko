// The overview: a button that copies a line, and on a phone one that sends the page to the computer. Without them the lines can be marked by hand.
for (const button of document.querySelectorAll('.line button')) {
  if (!navigator.clipboard) continue;
  button.hidden = false;
  button.addEventListener('click', async () => {
    await navigator.clipboard.writeText(button.previousElementSibling.textContent);
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = 'Copy'; }, 1600);
  });
}
const carry = document.getElementById('carry');
if (navigator.share) {
  carry.hidden = false;
  carry.addEventListener('click', () => navigator.share({ title: 'Dekko', text: 'Install Dekko on your computer:', url: 'https://dekko.aroice.in/overview/#set-up' }).catch(() => {}));      // they changed their mind
}
