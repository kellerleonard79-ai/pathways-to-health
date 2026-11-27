// Confirmed speakers, drawn as cards on speakers.html and (the first few) on the
// home page by js/main.js. While this list is empty, both pages show the
// "Lineup forthcoming" notice instead.
//
// Add only confirmed speakers, with details they have approved. One object each:
//
//   {
//     name: "Full Name",                     // required
//     title: "Position or title",            // required
//     organization: "Place of employment",   // required
//     session: "Keynote",                    // optional: "Keynote", "Panel" or "Breakout"
//     field: "Medicine",                     // optional: one of the six careers
//     expertise: ["Topic", "Topic"],         // optional: short areas of expertise
//     bio: "Two or three sentences.",        // optional
//     photo: "images/speakers/full-name.webp", // optional: 4:5 portrait, about 800×1000
//     photoAlt: "Portrait of Full Name",     // describe the photo if it shows more than a portrait
//   }
//
// Cards appear in the order listed here; put keynote speakers first.
window.PTH_SPEAKERS = [];
