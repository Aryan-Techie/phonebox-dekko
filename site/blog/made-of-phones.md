title: A website made of 48 old phones
description: How the first website of Dekko drew 48 old phones in the browser without a library: one mesh, a table on the graphics card, the maths of falling dominoes, and light that comes apart into colours.
short: One mesh, one table, and the maths of falling dominoes. How the first website was made, without a library.
answer: The first big version of this website was made of old phones. They queued, they became a wall of keys, a sea, a clock. It was one page, one canvas and no library. [Today there is one phone](/blog/one-real-phone/), and this is how the 48 worked.
date: 2026-12-25
order: 2
shows: theme
next: one-real-phone ninety-one-phones
---
## The idea

Dekko gives an old phone a job. So the website has one rule: **there is nothing on it but old phones looking for one.**

Forty-eight of them stand in line behind the headline. The one in front has the job already. It is the real thing: the same pages that run on a real phone, in a frame laid on the glass, and you can tap it. The others audition for every feature. They are the keys, the screen that shows the song, the drums with your tasks, the numbers of the clock.

One more rule followed from that: **the phone that works stays where it is, and everything else moves.**

## Forty-eight phones, one mesh

The phones are real. A list has the width, height, thickness, screen and colours of 91 models, and 48 of them are the crowd. When you see a Galaxy S7 beside a Pixel 3, their sizes are right to a tenth of a millimetre.

But the graphics card knows only one phone: a slab with round corners, made of 960 triangles. One call draws it once for every phone. What makes each one itself is a row in a small table that lies on the card as well: where it is, how it is turned, how large it is, its colour, where the camera sits, what is on its screen. JavaScript fills in the table sixty times a second and says *draw*.

That is all the page asks of the processor, and that is why it needs no library. All the code of the front page, with the list of 91 phones, is about 50 kilobytes when it is sent. That is less than one photo.

## Dominoes

The queue falls over when you scroll. That sounds like physics, and with physics it would run only forwards. But a page can be scrolled back, and then the phones have to stand up again.

So nothing is simulated. There is a formula for it. In a row of dominoes that has fallen, each one leans on the next, and from the angle of one follows the angle of the one before it:

```
angle[i] = angle[i + 1] + asin((step * cos(angle[i + 1]) - thickness) / height[i])
```

It is from [The domino effect](https://arxiv.org/abs/physics/0401018), a paper by the physicist J. M. J. van Leeuwen. Start at the phone the wave has reached and go backwards through the line. Real phones have different heights and thicknesses, so every one of them leans a little differently, and nobody had to draw that.

The same is true of everything here. Each formation is a function that gets a number and says where phone 17 is. Scroll position in, table out. It cannot get stuck and it runs backwards for free.

## Light that comes apart

When the phones fly from one formation to the next, they are fast, and fast things blur. A camera gets that blur because its shutter is open for a while. Here the flying phones are drawn five to nine times for one picture, each time a moment later, and the moments are added up.

Then we did something no camera does. **Red leaves first and blue comes last.** What stands still gets all three at the same place and stays white. What flies draws a rainbow. You see it best on the edges of the screens.

All of this costs time, so it happens only while something moves. A crowd at rest is drawn once, sharply, and then the page does nothing until you touch it.

## Text behind the phones

The headlines are real text, and the phones stand in front of them and throw shadows on them. A canvas on top of a page would normally cover it. This one is drawn on the colour of the page, and at the end that colour is subtracted again. What is left is exactly as opaque as it has to be: phones cover, shadows darken, the rest is glass.

## What happens on a slow computer

The page measures itself. If pictures take too long, it first draws fewer pixels, then fewer moments. If your system asks for less movement, the formations change without flying. And a browser without WebGL draws the same crowd with a plain pencil: no lamps and no rainbow, but everybody stands where they should.

## Look at it

It is [open source](https://github.com/Aryan-Techie/phonebox-dekko/tree/v1.8.0/site), like Dekko itself. The last version that has it is 1.8.0. The interesting files are `crowd.js`, which draws, and `shapes.js`, which knows where everybody stands.

And if one of the 48 is in your drawer: [find it here](/phones/).
