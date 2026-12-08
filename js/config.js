/* =========================================================
   The Archive — config.js
   Edit names, colours, texts and data locations here.
   ========================================================= */

// Column headers the site understands for Graphic / Fashion sheets.
// Each list = accepted header names (not case-sensitive). Add your own if you rename a column.
const ART_FIELDS = {
  id:          ["ID", "Item ID", "Entry No.", "Ref", "Reference"],
  title:       ["Title", "Name"],
  creator:     ["Artist / Creator", "Artist", "Creator", "Illustrator", "Designer", "Photographer", "Brand"],
  year:        ["Year", "Date", "Release Year"],
  category:    ["Category", "Type"],
  medium:      ["Medium", "Material", "Technique", "Fabric"],
  tags:        ["Tags", "Keywords"],
  collection:  ["Collection", "Series", "Season"],
  image:       ["Image URL", "Image", "Photo", "Photo URL", "Cover URL"],
  location:    ["Location", "Storage", "Shelf", "Drawer"],
  description: ["Description", "Notes", "Remarks"],
  status:      ["Status"],
  dateAdded:   ["Date of Entry", "Date Added"]
};

window.ARCHIVE_CONFIG = {
  siteName: "The Archive",
  headline: "Every record, sketch &amp; <em>silhouette</em> — in one place.",
  intro: "Search across the V Music Library, Graphic Archive and Fashion Archive. Type anything — an artist, a title, a label, a year, a designer or a colour.",
  searchHint: "Search records, artworks and garments…",
  homeAccent: "#16140F",
  pageSize: 48,

  labs: {
    music: {
      name: "V Music Library",
      short: "Music",
      accent: "#D9480F",
      description: "Vinyl LPs, 12″ and 7″ singles — from Cantopop classics and city pop to jazz, classical and electronic.",
      searchHint: "Search artist, title, label, catalogue no., year…",
      noun: ["record", "records"],
      creatorNoun: ["artist", "artists"],
      source: {
        // Option A: the Excel file inside the /data folder
        // url: "data/VinylStock.xlsx",
        // Option B: a Google Sheet → File › Share › Publish to web › Entire document › Microsoft Excel (.xlsx)
        // url: "https://docs.google.com/spreadsheets/d/e/XXXXXXXX/pub?output=xlsx",
           url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vR5AhsCnl9n7oZwrKAqNH4HRAi6UXuI7wiJza_9h1saENn89rt99-rY04ZluOP46dAKILQBzPQd0dVl/pub?output=xlsx",
        sheets: [
          { name: "Existing Stock (14-9-26)", prefix: "VML-",  location: "VML"  },
          { name: "Existing Stock (329)",     prefix: "A328-", location: "A328" }
        ]
      },
      fields: {
        id:        ["Entry No.", "Entry No"],
        catalog:   ["Category Number", "Catalogue Number", "Catalog Number", "Cat No."],
        artist:    ["Artist"],
        title:     ["Title"],
        country:   ["Country"],
        qty:       ["Quantity", "Vinyl Included"],
        genre:     ["Genre"],
        year:      ["Release Year", "Year"],
        publisher: ["Publisher", "Label"],
        signature: ["Signature"],
        lyrics:    ["Lyrics Sheet"],
        remarks:   ["Remarks"],
        status:    ["Status"],
        source:    ["Source"],
        dateAdded: ["Date of Entry"],
        cover:     ["Cover URL", "Cover", "Image URL"]   // optional column — add it to show real covers
      }
    },

    graphic: {
      name: "Graphic Archive",
      short: "Graphic",
      accent: "#2E5BFF",
      description: "Illustrations, hand drawings, posters and print ephemera — browse the wall or search by artist and medium.",
      searchHint: "Search title, artist, medium, tags…",
      noun: ["work", "works"],
      creatorNoun: ["artist", "artists"],
      labels: { creator: "Artist", category: "Category", medium: "Medium" },
      source: { url: "data/graphics.csv", sheets: [{ name: "Graphic Archive", prefix: "", location: "" }] },
      fields: ART_FIELDS
    },

    fashion: {
      name: "Fashion Archive",
      short: "Fashion",
      accent: "#B23A6F",
      description: "Garments, looks, lookbooks and textile studies — explore by designer, decade, category and material.",
      searchHint: "Search look, designer, material, colour…",
      noun: ["piece", "pieces"],
      creatorNoun: ["designer", "designers"],
      labels: { creator: "Designer", category: "Category", medium: "Material" },
      source: { url: "data/fashion.csv", sheets: [{ name: "Fashion Archive", prefix: "", location: "" }] },
      fields: ART_FIELDS
    }
  }
};