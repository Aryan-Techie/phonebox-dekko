// What the phones of the crowd show: 32 pictures on one sheet, four across, and tasks that are drawn here.
import { PAGES } from './shapes.js';

export const JOBS = 12;
const paper = Object.assign(document.createElement('canvas'), { width: 768, height: 354 }), pen = paper.getContext('2d');

/** One task as large as a phone. */
export function job(crowd, place, text, done, colour = '#8a8a90') {
  if (paper.width !== crowd.pageWidth) { paper.width = crowd.pageWidth; paper.height = crowd.pageHeight; }
  pen.setTransform(paper.width / 768, 0, 0, paper.height / 354, 0, 0);
  pen.fillStyle = done ? '#1f8f4a' : '#000'; pen.fillRect(0, 0, 768, 354);
  pen.lineWidth = 9; pen.lineCap = pen.lineJoin = 'round';
  pen.beginPath(); pen.arc(122, 177, 47, 0, 7);
  if (done) { pen.fillStyle = '#fff'; pen.fill(); pen.strokeStyle = '#1f8f4a'; pen.lineWidth = 11; pen.beginPath(); pen.moveTo(102, 179); pen.lineTo(117, 194); pen.lineTo(144, 163); pen.stroke(); } else { pen.strokeStyle = colour; pen.stroke(); }
  pen.fillStyle = '#fff'; pen.font = '600 66px Anek, sans-serif'; pen.textBaseline = 'middle';
  const lines = [''];
  for (const word of text.split(' ')) { const last = lines.length - 1; if (pen.measureText(lines[last] + ' ' + word).width > 470 && lines[last]) lines.push(word); else lines[last] = (lines[last] + ' ' + word).trim(); }
  lines.slice(0, 3).forEach((line, i, all) => pen.fillText(line, 210, 184 + (i - (Math.min(3, all.length) - 1) / 2) * 70));
  crowd.put(PAGES.jobs + place, paper);
}

/** Puts the sheet on the card. `tasks`: invented ones, for a page without a phone that has its own. */
export async function pictures(stage, tasks) {
  const sheet = new Image(), { pageWidth: wide, pageHeight: high } = stage.crowd;
  sheet.src = wide < 768 ? '/media/crowd-small.webp' : '/media/crowd.webp';
  await sheet.decode();
  for (let i = 0; i < 32; i++) stage.crowd.put(i, await createImageBitmap(sheet, (i % 4) * wide, Math.floor(i / 4) * high, wide, high));
  await document.fonts.load('600 60px Anek');
  if (tasks) for (let i = 0; i < JOBS; i++) job(stage.crowd, i, ['Water the plants', 'Book the train', 'Send the poster', 'Call the bike shop', 'Return the library books', 'Try the lentil recipe'][i % 6], i % 4 === 0, ['#ff453a', '#ff9f0a', '#0a84ff', '#8a8a90'][i % 4]);
  stage.touch();
}
