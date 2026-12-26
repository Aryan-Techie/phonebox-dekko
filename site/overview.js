// The overview: a button that copies a line, and on a phone one that sends the link to the computer. Without them the lines can be marked by hand.
for (const button of document.querySelectorAll('.line button')) {
  if (!navigator.clipboard) continue;
  button.hidden = false;
  button.addEventListener('click', async () => {
    await navigator.clipboard.writeText(button.previousElementSibling.textContent);
    button.textContent = 'Copied';
    document.getElementById('starred').innerHTML = 'If you like it, <a href="https://github.com/Aryan-Techie/phonebox-dekko">a star on GitHub</a> helps other people find it.';
    setTimeout(() => { button.textContent = 'Copy'; }, 1600);
  });
}
const carry = document.getElementById('carry');
if (navigator.share) {
  carry.hidden = false;
  carry.addEventListener('click', () => navigator.share({ title: 'Dekko', text: 'Install Dekko on your computer:', url: 'https://github.com/Aryan-Techie/phonebox-dekko#install' }).catch(() => {}));      // they changed their mind
}
