"""The free photos picked for each destination (Unsplash and Pexels), as get-romoa-photos.ps1 names the files.

Used by add_destinations when a folder has the photos but no credits.csv.
"""

PICKS: dict[str, list[dict]] = {
 "Zanzibar": [
  {
   "file": "01 Cover - Dhows off a beach.jpg",
   "use": "Cover",
   "caption": "Dhows off a beach",
   "credit": "Olga Budko / Unsplash",
   "page": "https://unsplash.com/photos/boats-on-turquoise-beach-with-umbrellas-hl0W9gS0C6k"
  },
  {
   "file": "02 Photo - White sand and a wooden pier.jpg",
   "use": "Photo",
   "caption": "White sand and a wooden pier",
   "credit": "Mulberry Digital / Unsplash",
   "page": "https://unsplash.com/photos/white-sand-beach-in-zanzibar-e6dRLBx6Kg8"
  },
  {
   "file": "03 Photo - Stone Town seafront.jpg",
   "use": "Photo",
   "caption": "Stone Town seafront",
   "credit": "Micah Camper / Unsplash",
   "page": "https://unsplash.com/photos/a-group-of-buildings-next-to-a-body-of-water-Iiy27D3psG8"
  },
  {
   "file": "04 Photo - Stone Town alley.jpg",
   "use": "Photo",
   "caption": "Stone Town alley",
   "credit": "Morgan Nott / Unsplash",
   "page": "https://unsplash.com/photos/a-man-walking-down-a-narrow-alley-way-6KO_2XG41r4"
  },
  {
   "file": "05 Photo - Kitesurfing at sunset.jpg",
   "use": "Photo",
   "caption": "Kitesurfing at sunset",
   "credit": "Ilona K / Unsplash",
   "page": "https://unsplash.com/photos/kitesurfing-at-sunset-on-a-tropical-beach-R3cZXp9Phrk"
  },
  {
   "file": "06 Photo - Seaweed harvest in the lagoon.jpg",
   "use": "Photo",
   "caption": "Seaweed harvest in the lagoon",
   "credit": "Taryn Elliott / Pexels",
   "page": "https://www.pexels.com/photo/women-in-colorful-dresses-walking-in-water-along-the-beach-with-palm-trees-5993373/"
  },
  {
   "file": "07 Photo spot - Nungwi beach dhows - Nungwi beach from above.jpg",
   "use": "Photo spot - Nungwi beach dhows",
   "caption": "Nungwi beach from above",
   "credit": "Dmitry Limonov / Pexels",
   "page": "https://www.pexels.com/photo/aerial-view-of-town-near-the-ocean-9122382/"
  },
  {
   "file": "08 Photo spot - Forodhani Gardens at sunset - Boats at sunset.jpg",
   "use": "Photo spot - Forodhani Gardens at sunset",
   "caption": "Boats at sunset",
   "credit": "Taryn Elliott / Pexels",
   "page": "https://www.pexels.com/photo/white-boats-on-body-of-water-5993893/"
  }
 ],
 "Maasai Mara": [
  {
   "file": "01 Cover - Pride of lions.jpg",
   "use": "Cover",
   "caption": "Pride of lions",
   "credit": "Leonard von Bibra / Unsplash",
   "page": "https://unsplash.com/photos/pride-of-lion-on-field-L4-BDd01wmM"
  },
  {
   "file": "02 Photo spot - Mara River crossing point - Wildebeest crossing the river.jpg",
   "use": "Photo spot - Mara River crossing point",
   "caption": "Wildebeest crossing the river",
   "credit": "Jorge Tung / Unsplash",
   "page": "https://unsplash.com/photos/wildebeest-herd-crossing-savanna-river-1pZJqQlgpsY"
  },
  {
   "file": "03 Photo - Balloon over zebras.jpg",
   "use": "Photo",
   "caption": "Balloon over zebras",
   "credit": "sutirta budiman / Unsplash",
   "page": "https://unsplash.com/photos/red-and-yellow-hot-air-balloon-over-field-with-zebras-kjOBqwMUnWw"
  },
  {
   "file": "04 Photo - Wildebeest herd.jpg",
   "use": "Photo",
   "caption": "Wildebeest herd",
   "credit": "Harshil Gudka / Unsplash",
   "page": "https://unsplash.com/photos/wildebeest-herd-running-on-savanna-aKcVSSDotgo"
  },
  {
   "file": "05 Photo - Giraffes and zebras.jpg",
   "use": "Photo",
   "caption": "Giraffes and zebras",
   "credit": "Heather M. Edwards / Unsplash",
   "page": "https://unsplash.com/photos/group-of-giraffes-and-zebras-taC5veAcyiA"
  },
  {
   "file": "06 Photo - Lioness in golden light.jpg",
   "use": "Photo",
   "caption": "Lioness in golden light",
   "credit": "Anushka Srivastav / Unsplash",
   "page": "https://unsplash.com/photos/lioness-licking-nose-in-golden-light-bTbshcmB3gQ"
  },
  {
   "file": "07 Photo spot - Lone acacia at sunset (stand-in) - Zebras in golden grass.jpg",
   "use": "Photo spot - Lone acacia at sunset (stand-in)",
   "caption": "Zebras in golden grass",
   "credit": "sutirta budiman / Unsplash",
   "page": "https://unsplash.com/photos/group-of-zebra-walking-on-wheat-field-Jgiv1rSIpVM"
  }
 ],
 "Cape Town": [
  {
   "file": "01 Cover - City and Table Mountain.jpg",
   "use": "Cover",
   "caption": "City and Table Mountain",
   "credit": "Tobias Reich / Unsplash",
   "page": "https://unsplash.com/photos/aerial-view-of-city-near-mountain-during-daytime-1GgWbP74phY"
  },
  {
   "file": "02 Photo - Clifton beach and the Twelve Apostles.jpg",
   "use": "Photo",
   "caption": "Clifton beach and the Twelve Apostles",
   "credit": "kylefromthenorth / Unsplash",
   "page": "https://unsplash.com/photos/clifton-beach-and-twelve-apostles-mountains-UrhglJ-2Q8M"
  },
  {
   "file": "03 Photo - Penguins at Boulders Beach.jpg",
   "use": "Photo",
   "caption": "Penguins at Boulders Beach",
   "credit": "Casey Allen / Unsplash",
   "page": "https://unsplash.com/photos/african-penguins-on-seashore-beside-boulder-UjpEGHu8uNU"
  },
  {
   "file": "04 Photo - Cable car above the clouds.jpg",
   "use": "Photo",
   "caption": "Cable car above the clouds",
   "credit": "Thomas Bennie / Unsplash",
   "page": "https://unsplash.com/photos/cable-car-above-clouds-in-cape-town-R1_Rt0Xz1_I"
  },
  {
   "file": "05 Photo spot - Bo-Kaap, Wale Street - Bo-Kaap houses.jpg",
   "use": "Photo spot - Bo-Kaap, Wale Street",
   "caption": "Bo-Kaap houses",
   "credit": "Adrien Olichon / Unsplash",
   "page": "https://unsplash.com/photos/colorful-houses-and-a-construction-crane-in-a-city-tCVY_EC5JeU"
  },
  {
   "file": "06 Photo spot - Signal Hill at sunset (stand-in) - Peak over the coast.jpg",
   "use": "Photo spot - Signal Hill at sunset (stand-in)",
   "caption": "Peak over the coast",
   "credit": "Mario Scheibl / Unsplash",
   "page": "https://unsplash.com/photos/mountain-peak-overlooking-the-ocean-and-coastline-RQjmFUSCBP8"
  },
  {
   "file": "07 Photo - Beach under mountains.jpg",
   "use": "Photo",
   "caption": "Beach under mountains",
   "credit": "Asher Pardey / Unsplash",
   "page": "https://unsplash.com/photos/scenic-beach-ocean-and-town-under-majestic-mountains-KdQLF1p2YUM"
  }
 ],
 "Marrakech": [
  {
   "file": "01 Cover - Koutoubia and the Atlas.jpg",
   "use": "Cover",
   "caption": "Koutoubia and the Atlas",
   "credit": "Paul Macallan / Unsplash",
   "page": "https://unsplash.com/photos/koutoubia-mosque-minaret-in-marrakesh-CFKksjYRSQ8"
  },
  {
   "file": "02 Photo - Lanterns in the market.jpg",
   "use": "Photo",
   "caption": "Lanterns in the market",
   "credit": "quentin touvard / Unsplash",
   "page": "https://unsplash.com/photos/ornate-lanterns-illuminate-a-bustling-moroccan-marketplace-at-night-FHaZJFdoK2o"
  },
  {
   "file": "03 Photo spot - Cafe terrace over Jemaa el-Fnaa - Square at dusk.jpg",
   "use": "Photo spot - Cafe terrace over Jemaa el-Fnaa",
   "caption": "Square at dusk",
   "credit": "Val Vesa / Unsplash",
   "page": "https://unsplash.com/photos/busy-marketplace-with-a-tall-minaret-at-dusk-eEHJ1ZSAZTg"
  },
  {
   "file": "04 Photo - Spices in the souk.jpg",
   "use": "Photo",
   "caption": "Spices in the souk",
   "credit": "zakariae daoui / Unsplash",
   "page": "https://unsplash.com/photos/spices-and-dried-flowers-in-market-Dql2_LN5sRg"
  },
  {
   "file": "05 Photo - Carriage at the Koutoubia.jpg",
   "use": "Photo",
   "caption": "Carriage at the Koutoubia",
   "credit": "Rumman Amin / Unsplash",
   "page": "https://unsplash.com/photos/horse-carriage-at-koutoubia-mosque-marrakech-bzFHhYKdIa0"
  },
  {
   "file": "06 Photo - Mosaic tiles and a carved door.jpg",
   "use": "Photo",
   "caption": "Mosaic tiles and a carved door",
   "credit": "AlaDin Habboubi / Unsplash",
   "page": "https://unsplash.com/photos/ornate-moroccan-architecture-with-mosaic-tiles-and-carved-wooden-door-3O8srHiMiM8"
  }
 ],
 "Cairo and Giza": [
  {
   "file": "01 Cover - The Sphinx and the Great Pyramid.jpg",
   "use": "Cover",
   "caption": "The Sphinx and the Great Pyramid",
   "credit": "Alex Azabache / Unsplash",
   "page": "https://unsplash.com/photos/great-sphinx-and-great-pyramid-giza-MoonoldXeqs"
  },
  {
   "file": "02 Photo spot - Panorama point, Giza - The pyramids in the desert.jpg",
   "use": "Photo spot - Panorama point, Giza",
   "caption": "The pyramids in the desert",
   "credit": "Abdelrhman Allam / Unsplash",
   "page": "https://unsplash.com/photos/the-pyramids-of-giza-are-in-the-desert-QWVRtZuRFhg"
  },
  {
   "file": "03 Photo - Camels and three pyramids.jpg",
   "use": "Photo",
   "caption": "Camels and three pyramids",
   "credit": "Moxin Wang / Unsplash",
   "page": "https://unsplash.com/photos/a-group-of-people-riding-camels-in-front-of-three-pyramids-LqKS08FCehc"
  },
  {
   "file": "04 Photo - Pyramid of Khafre.jpg",
   "use": "Photo",
   "caption": "Pyramid of Khafre",
   "credit": "Jeremy Bishop / Unsplash",
   "page": "https://unsplash.com/photos/pyramid-of-khafre-HcgK4WoBwzg"
  },
  {
   "file": "05 Photo - Pyramids from the air.jpg",
   "use": "Photo",
   "caption": "Pyramids from the air",
   "credit": "Dario Morandotti / Unsplash",
   "page": "https://unsplash.com/photos/aerial-photography-of-pyramids-of-egypt-rxv2qwYPe6s"
  },
  {
   "file": "06 Photo - Pyramid under blue sky.jpg",
   "use": "Photo",
   "caption": "Pyramid under blue sky",
   "credit": "Osama Elsayed / Unsplash",
   "page": "https://unsplash.com/photos/brown-pyramid-under-blue-sky-during-daytime-vqRMXgVtGXM"
  }
 ],
 "Kigali and Volcanoes": [
  {
   "file": "01 Cover - Gorilla in the grass.jpg",
   "use": "Cover",
   "caption": "Gorilla in the grass",
   "credit": "Bob Brewer / Unsplash",
   "page": "https://unsplash.com/photos/black-gorilla-lying-on-green-grass-during-daytime-pJGA1LYp_lc"
  },
  {
   "file": "02 Photo - Nyandungu Eco-Park.jpg",
   "use": "Photo",
   "caption": "Nyandungu Eco-Park",
   "credit": "Protais Benjamin MUGENZI / Unsplash",
   "page": "https://unsplash.com/photos/nyandungu-eco-park-aerial-view-in-kigali-d_3BZ9wISCc"
  },
  {
   "file": "03 Photo spot - Twin Lakes viewpoint (stand-in) - Lake and hills.jpg",
   "use": "Photo spot - Twin Lakes viewpoint (stand-in)",
   "caption": "Lake and hills",
   "credit": "Protais Benjamin MUGENZI / Unsplash",
   "page": "https://unsplash.com/photos/lake-with-grassy-island-and-buildings-on-a-distant-hill-TbLHLm-NHKc"
  },
  {
   "file": "04 Photo - Misty sunrise.jpg",
   "use": "Photo",
   "caption": "Misty sunrise",
   "credit": "maxime niyomwungeri / Unsplash",
   "page": "https://unsplash.com/photos/silhouetted-trees-in-misty-field-z-lNmXoXt-k"
  },
  {
   "file": "05 Photo - Road through the forest.jpg",
   "use": "Photo",
   "caption": "Road through the forest",
   "credit": "Faustin T / Unsplash",
   "page": "https://unsplash.com/photos/road-near-forest-cryqKSeLX74"
  },
  {
   "file": "06 Photo spot - Kigali hills at dusk (stand-in) - Kigali at night.jpg",
   "use": "Photo spot - Kigali hills at dusk (stand-in)",
   "caption": "Kigali at night",
   "credit": "SHIMO yann / Unsplash",
   "page": "https://unsplash.com/photos/two-people-walking-down-a-lit-street-at-night-2W7OWirnmQg"
  }
 ],
 "Madeira": [
  {
   "file": "01 Cover + Photo spot - Pico do Arieiro sunrise - Ridge path above the clouds.jpg",
   "use": "Cover + Photo spot - Pico do Arieiro sunrise",
   "caption": "Ridge path above the clouds",
   "credit": "Colin Watts / Unsplash",
   "page": "https://unsplash.com/photos/stone-path-on-mountain-ridge-8t9suFOw7uI"
  },
  {
   "file": "02 Photo - Green mountains over the sea.jpg",
   "use": "Photo",
   "caption": "Green mountains over the sea",
   "credit": "Colin Watts / Unsplash",
   "page": "https://unsplash.com/photos/green-and-brown-mountain-beside-body-of-water-during-daytime-C8e3LGjg3fc"
  },
  {
   "file": "03 Photo - Levada walk.jpg",
   "use": "Photo",
   "caption": "Levada walk",
   "credit": "Reinaldo Photography / Unsplash",
   "page": "https://unsplash.com/photos/hikers-walk-along-a-narrow-path-beside-a-water-channel-sSBs7w7suvE"
  },
  {
   "file": "04 Photo - Waterfall into the sea.jpg",
   "use": "Photo",
   "caption": "Waterfall into the sea",
   "credit": "Mick Waanders / Unsplash",
   "page": "https://unsplash.com/photos/coastal-cliffs-with-a-waterfall-cascading-into-the-ocean-Ael_O98yBwI"
  },
  {
   "file": "05 Photo - Village in a green valley.jpg",
   "use": "Photo",
   "caption": "Village in a green valley",
   "credit": "François Saint-Léger / Unsplash",
   "page": "https://unsplash.com/photos/valley-village-nestled-among-lush-green-mountains-under-clouds-t3hiAaJ0vns"
  },
  {
   "file": "06 Photo - Misty peaks and flowers.jpg",
   "use": "Photo",
   "caption": "Misty peaks and flowers",
   "credit": "Colin Watts / Unsplash",
   "page": "https://unsplash.com/photos/misty-mountain-peaks-with-purple-flowers-in-foreground-jckN7KiMOXY"
  }
 ],
 "Tbilisi": [
  {
   "file": "01 Cover - City and golden-domed cathedral.jpg",
   "use": "Cover",
   "caption": "City and golden-domed cathedral",
   "credit": "Bao Menglong / Unsplash",
   "page": "https://unsplash.com/photos/tbilisi-cityscape-with-a-golden-domed-cathedral-and-distant-hills-ZYff8QBFcBc"
  },
  {
   "file": "02 Photo spot - Narikala Fortress walls - Old Tbilisi from above.jpg",
   "use": "Photo spot - Narikala Fortress walls",
   "caption": "Old Tbilisi from above",
   "credit": "K T / Unsplash",
   "page": "https://unsplash.com/photos/aerial-view-of-city-buildings-during-daytime-xVLdFIxcDCc"
  },
  {
   "file": "03 Photo - Mother of Georgia statue.jpg",
   "use": "Photo",
   "caption": "Mother of Georgia statue",
   "credit": "Aleksandr Artiushenko / Unsplash",
   "page": "https://unsplash.com/photos/cityscape-with-statue-on-a-green-hill-above-buildings-below-Ms7Pg3mCva4"
  },
  {
   "file": "04 Photo - Flags over a street.jpg",
   "use": "Photo",
   "caption": "Flags over a street",
   "credit": "Nikita Pishchugin / Unsplash",
   "page": "https://unsplash.com/photos/georgian-flags-strung-across-a-narrow-city-street-wE1Bb0lJ_tY"
  },
  {
   "file": "05 Photo - Old town by the river.jpg",
   "use": "Photo",
   "caption": "Old town by the river",
   "credit": "Nino Gakhokia / Unsplash",
   "page": "https://unsplash.com/photos/brown-concrete-building-near-body-of-water-during-daytime-24d9N5UsVYs"
  },
  {
   "file": "06 Photo - Clock tower.jpg",
   "use": "Photo",
   "caption": "Clock tower",
   "credit": "Mike Swigunski / Unsplash",
   "page": "https://unsplash.com/photos/brown-concrete-building-with-clock-tower-DV_v3BfSM7A"
  },
  {
   "file": "07 Photo spot - Gergeti Trinity Church (stand-in) - Mountain village.jpg",
   "use": "Photo spot - Gergeti Trinity Church (stand-in)",
   "caption": "Mountain village",
   "credit": "giorgi gvilava / Unsplash",
   "page": "https://unsplash.com/photos/village-during-daytime-ZTTjG9CS0c0"
  }
 ],
 "Albanian Riviera": [
  {
   "file": "01 Cover - Turquoise water and a boat.jpg",
   "use": "Cover",
   "caption": "Turquoise water and a boat",
   "credit": "Adventure Albania / Unsplash",
   "page": "https://unsplash.com/photos/beautiful-turquoise-water-with-a-boat-and-greenery-FKGFQ1x3PTw"
  },
  {
   "file": "02 Photo spot - Ksamil islands from the shore - Island from above.jpg",
   "use": "Photo spot - Ksamil islands from the shore",
   "caption": "Island from above",
   "credit": "B. / Unsplash",
   "page": "https://unsplash.com/photos/an-aerial-view-of-an-island-in-the-ocean-3dqAOHP06ns"
  },
  {
   "file": "03 Photo - Beach from above.jpg",
   "use": "Photo",
   "caption": "Beach from above",
   "credit": "B. / Unsplash",
   "page": "https://unsplash.com/photos/an-aerial-view-of-a-beach-with-umbrellas-and-boats-zMFW6fEkElU"
  },
  {
   "file": "04 Photo - Clear water beach.jpg",
   "use": "Photo",
   "caption": "Clear water beach",
   "credit": "Adventure Albania / Unsplash",
   "page": "https://unsplash.com/photos/beautiful-beach-scene-with-clear-water-and-resorts-NOyxfhv9EIg"
  },
  {
   "file": "05 Photo - Red boat by a jetty.jpg",
   "use": "Photo",
   "caption": "Red boat by a jetty",
   "credit": "Polina Rytova / Unsplash",
   "page": "https://unsplash.com/photos/red-boat-on-body-of-water-near-brown-wooden-foot-board-s8meKJ9iUT8"
  },
  {
   "file": "06 Photo - Beach with straw umbrellas.jpg",
   "use": "Photo",
   "caption": "Beach with straw umbrellas",
   "credit": "Michel Struharova / Unsplash",
   "page": "https://unsplash.com/photos/a-sandy-beach-with-lounge-chairs-and-straw-umbrellas-VBQp2qt5-Vk"
  }
 ],
 "Sardinia": [
  {
   "file": "01 Cover - Boats on a turquoise sea.jpg",
   "use": "Cover",
   "caption": "Boats on a turquoise sea",
   "credit": "Denisa-Elena Ficau / Unsplash",
   "page": "https://unsplash.com/photos/boats-sail-on-a-turquoise-sea-near-a-rocky-coastline-rx14QJSwvc0"
  },
  {
   "file": "02 Photo - Castelsardo.jpg",
   "use": "Photo",
   "caption": "Castelsardo",
   "credit": "Daan Verhoost / Unsplash",
   "page": "https://unsplash.com/photos/hillside-town-in-castelsardo-sardinia-s3TJCPNQbOA"
  },
  {
   "file": "03 Photo spot - Cala Goloritze (stand-in) - Boat between cliffs.jpg",
   "use": "Photo spot - Cala Goloritze (stand-in)",
   "caption": "Boat between cliffs",
   "credit": "Domenico Adornato / Unsplash",
   "page": "https://unsplash.com/photos/a-white-boat-navigates-blue-water-between-towering-cliffs-hYwLcFDp-pA"
  },
  {
   "file": "04 Photo - Sea cave.jpg",
   "use": "Photo",
   "caption": "Sea cave",
   "credit": "Jan Suchánek / Unsplash",
   "page": "https://unsplash.com/photos/motorboat-near-limestone-cliff-sea-cave-vNgIggSM4Vk"
  },
  {
   "file": "05 Photo spot - Alghero sea walls (stand-in) - Coastal village.jpg",
   "use": "Photo spot - Alghero sea walls (stand-in)",
   "caption": "Coastal village",
   "credit": "Domenico Adornato / Unsplash",
   "page": "https://unsplash.com/photos/coastal-village-on-a-hill-overlooking-the-blue-ocean-F-PD_uMWgFQ"
  },
  {
   "file": "06 Photo - Swimmers on a clear beach.jpg",
   "use": "Photo",
   "caption": "Swimmers on a clear beach",
   "credit": "Ivan Ragozin / Unsplash",
   "page": "https://unsplash.com/photos/people-swimming-on-beach-during-daytime-G5MRCi0qRog"
  }
 ],
 "Santorini": [
  {
   "file": "01 Cover - Blue domes over the sea.jpg",
   "use": "Cover",
   "caption": "Blue domes over the sea",
   "credit": "Wojciech Wyszkowski / Unsplash",
   "page": "https://unsplash.com/photos/white-buildings-with-blue-domes-overlook-the-ocean-in-santorini-64nCpuzkgVY"
  },
  {
   "file": "02 Photo spot - Oia castle at sunset - Oia in evening light.jpg",
   "use": "Photo spot - Oia castle at sunset",
   "caption": "Oia in evening light",
   "credit": "James Ting / Unsplash",
   "page": "https://unsplash.com/photos/white-buildings-on-oia-cliffside-6N2mSJsKTtA"
  },
  {
   "file": "03 Photo - Cliff-top at sunset.jpg",
   "use": "Photo",
   "caption": "Cliff-top at sunset",
   "credit": "Xiaoqian Shen / Unsplash",
   "page": "https://unsplash.com/photos/white-buildings-on-a-cliff-overlooking-the-sea-at-sunset-80w-xeuaXbI"
  },
  {
   "file": "04 Photo - Blue dome on the cliff.jpg",
   "use": "Photo",
   "caption": "Blue dome on the cliff",
   "credit": "Chloé Lefleur / Unsplash",
   "page": "https://unsplash.com/photos/a-view-of-a-blue-domed-building-on-the-edge-of-a-cliff-DbBwe7nGr3k"
  },
  {
   "file": "05 Photo - Cat above the caldera.jpg",
   "use": "Photo",
   "caption": "Cat above the caldera",
   "credit": "Anastase Maragos / Unsplash",
   "page": "https://unsplash.com/photos/cat-on-white-wall-in-santorini--X5qLcccr_0"
  },
  {
   "file": "06 Photo spot - Imerovigli Skaros Rock (stand-in) - Village over the Aegean.jpg",
   "use": "Photo spot - Imerovigli Skaros Rock (stand-in)",
   "caption": "Village over the Aegean",
   "credit": "Wojciech Wyszkowski / Unsplash",
   "page": "https://unsplash.com/photos/santorini-village-with-blue-domed-buildings-overlooking-the-aegean-sea-69sip5u1TQQ"
  }
 ],
 "Istanbul": [
  {
   "file": "01 Cover - Suleymaniye over the harbour.jpg",
   "use": "Cover",
   "caption": "Suleymaniye over the harbour",
   "credit": "Ibrahim Uzun / Unsplash",
   "page": "https://unsplash.com/photos/suleymaniye-mosque-skyline-in-istanbul-2uemAqyp9rk"
  },
  {
   "file": "02 Photo - Galata Tower.jpg",
   "use": "Photo",
   "caption": "Galata Tower",
   "credit": "Anna Berdnik / Unsplash",
   "page": "https://unsplash.com/photos/galata-tower-cityscape-in-istanbul-0n0AHB1fgTQ"
  },
  {
   "file": "03 Photo - Ferry on the Bosphorus.jpg",
   "use": "Photo",
   "caption": "Ferry on the Bosphorus",
   "credit": "Engin Yapici / Unsplash",
   "page": "https://unsplash.com/photos/ferry-crossing-bosphorus-in-istanbul-WA1u0scVLZU"
  },
  {
   "file": "04 Photo - Maiden's Tower.jpg",
   "use": "Photo",
   "caption": "Maiden's Tower",
   "credit": "Ibrahim Uzun / Unsplash",
   "page": "https://unsplash.com/photos/maiden-tower-on-bosphorus-in-istanbul-9FkQpB2rVjw"
  },
  {
   "file": "05 Photo spot - Galata Bridge at dusk - Mosque and bridge at sunset.jpg",
   "use": "Photo spot - Galata Bridge at dusk",
   "caption": "Mosque and bridge at sunset",
   "credit": "Spenser Sembrat / Unsplash",
   "page": "https://unsplash.com/photos/mosque-by-the-water-at-sunset-with-bridge-O1n-f15L668"
  },
  {
   "file": "06 Photo spot - Suleymaniye Mosque terrace - Suleymaniye and ferries.jpg",
   "use": "Photo spot - Suleymaniye Mosque terrace",
   "caption": "Suleymaniye and ferries",
   "credit": "Mesut Yalçın / Unsplash",
   "page": "https://unsplash.com/photos/suleymaniye-mosque-and-ferries-in-istanbul-ySPkABwXxAY"
  }
 ],
 "Reykjavik and the South Coast": [
  {
   "file": "01 Cover - Black sand beach and sea stacks.jpg",
   "use": "Cover",
   "caption": "Black sand beach and sea stacks",
   "credit": "Rodrigo Kammer / Unsplash",
   "page": "https://unsplash.com/photos/black-sand-beach-and-sea-stacks-77L0RonUQ2Y"
  },
  {
   "file": "02 Photo spot - Seljalandsfoss from behind (stand-in) - Waterfall below a cliff.jpg",
   "use": "Photo spot - Seljalandsfoss from behind (stand-in)",
   "caption": "Waterfall below a cliff",
   "credit": "Yvon Hoogers / Unsplash",
   "page": "https://unsplash.com/photos/a-waterfall-with-a-cliff-in-the-background-EC1krzTR3a0"
  },
  {
   "file": "03 Photo - Waterfall in a canyon.jpg",
   "use": "Photo",
   "caption": "Waterfall in a canyon",
   "credit": "Yvon Hoogers / Unsplash",
   "page": "https://unsplash.com/photos/a-waterfall-in-a-rocky-canyon--q633AVWCDI"
  },
  {
   "file": "04 Photo - Plane wreck.jpg",
   "use": "Photo",
   "caption": "Plane wreck",
   "credit": "anastasiya kavalchyk / Unsplash",
   "page": "https://unsplash.com/photos/white-and-blue-airplane-on-brown-sand-during-daytime-JA7_ZXTLY_o"
  },
  {
   "file": "05 Photo - Black sand coast.jpg",
   "use": "Photo",
   "caption": "Black sand coast",
   "credit": "Rodrigo Kammer / Unsplash",
   "page": "https://unsplash.com/photos/black-sand-beach-along-coastline-XzheIg_AyQY"
  },
  {
   "file": "06 Photo - Sunset over cliffs.jpg",
   "use": "Photo",
   "caption": "Sunset over cliffs",
   "credit": "Misha Martin / Unsplash",
   "page": "https://unsplash.com/photos/the-sun-is-setting-over-the-ocean-with-cliffs-in-the-background-3ATXXUq0q-g"
  }
 ],
 "Okinawa": [
  {
   "file": "01 Cover + Photo spot - Cape Manzamo (stand-in) - Green cliff over a cove.jpg",
   "use": "Cover + Photo spot - Cape Manzamo (stand-in)",
   "caption": "Green cliff over a cove",
   "credit": "T K / Unsplash",
   "page": "https://unsplash.com/photos/lush-green-cliff-overlooking-a-turquoise-ocean-cove-cMNO8bYuFgs"
  },
  {
   "file": "02 Photo spot - Kouri Bridge - Bridge over turquoise water.jpg",
   "use": "Photo spot - Kouri Bridge",
   "caption": "Bridge over turquoise water",
   "credit": "AO NURA / Unsplash",
   "page": "https://unsplash.com/photos/concrete-bridge-over-turquoise-water-Q2jCMZ8wmE4"
  },
  {
   "file": "03 Photo - Beach and islet.jpg",
   "use": "Photo",
   "caption": "Beach and islet",
   "credit": "Zion C / Unsplash",
   "page": "https://unsplash.com/photos/tropical-beach-with-a-rocky-islet-and-long-bridge-kwgiP9UwXhU"
  },
  {
   "file": "04 Photo - Outrigger boat.jpg",
   "use": "Photo",
   "caption": "Outrigger boat",
   "credit": "keizo okada / Unsplash",
   "page": "https://unsplash.com/photos/outrigger-boat-with-yellow-sail-2LwEKc88jtk"
  },
  {
   "file": "05 Photo - Palm-lined street.jpg",
   "use": "Photo",
   "caption": "Palm-lined street",
   "credit": "Roméo A. / Unsplash",
   "page": "https://unsplash.com/photos/a-city-street-lined-with-palm-trees-and-shops-RHd0VtC0bLw"
  },
  {
   "file": "06 Photo - Sandy beach.jpg",
   "use": "Photo",
   "caption": "Sandy beach",
   "credit": "Yasuaki Uechi / Unsplash",
   "page": "https://unsplash.com/photos/a-beach-with-a-sandy-beach-and-green-bushes-JdE62Hcw8x4"
  }
 ],
 "Kyoto": [
  {
   "file": "01 Cover + Photo spot - Yasaka Pagoda from Ninenzaka - Pagoda over a narrow street.jpg",
   "use": "Cover + Photo spot - Yasaka Pagoda from Ninenzaka",
   "caption": "Pagoda over a narrow street",
   "credit": "Roméo A. / Unsplash",
   "page": "https://unsplash.com/photos/pagoda-on-narrow-street-in-kyoto-SlIl9eZjWUc"
  },
  {
   "file": "02 Photo - Old street at night.jpg",
   "use": "Photo",
   "caption": "Old street at night",
   "credit": "Tobias Reich / Unsplash",
   "page": "https://unsplash.com/photos/traditional-japanese-street-with-pagoda-at-night-fqqneZ8Fwxs"
  },
  {
   "file": "03 Photo - Pagoda in cherry blossom.jpg",
   "use": "Photo",
   "caption": "Pagoda in cherry blossom",
   "credit": "ERIC MIYAGI / Unsplash",
   "page": "https://unsplash.com/photos/orange-pagoda-surrounded-by-blooming-cherry-blossoms-RqEHRPk8P3s"
  },
  {
   "file": "04 Photo spot - Kiyomizu-dera stage (stand-in) - Temple at sunset.jpg",
   "use": "Photo spot - Kiyomizu-dera stage (stand-in)",
   "caption": "Temple at sunset",
   "credit": "Nathalie Lays / Unsplash",
   "page": "https://unsplash.com/photos/traditional-japanese-temple-with-cherry-blossoms-at-sunset-4Q-Rbu8Ipcg"
  },
  {
   "file": "05 Photo - Canal and cherry trees.jpg",
   "use": "Photo",
   "caption": "Canal and cherry trees",
   "credit": "PJH / Unsplash",
   "page": "https://unsplash.com/photos/a-canal-lined-with-cherry-blossom-trees-and-buildings-ju-yTR262-g"
  },
  {
   "file": "06 Photo - Kimono on an old street.jpg",
   "use": "Photo",
   "caption": "Kimono on an old street",
   "credit": "Sorasak / Unsplash",
   "page": "https://unsplash.com/photos/two-women-in-purple-and-pink-kimono-standing-on-street-_UIN-pFfJ7c"
  }
 ],
 "Bangkok": [
  {
   "file": "01 Cover + Photo spot - Wat Arun from the river - Wat Arun.jpg",
   "use": "Cover + Photo spot - Wat Arun from the river",
   "caption": "Wat Arun",
   "credit": "Anantachai Saothong / Unsplash",
   "page": "https://unsplash.com/photos/wat-arun-temple-in-bangkok-0DKDTSFBXc8"
  },
  {
   "file": "02 Photo - Wat Pho stupas.jpg",
   "use": "Photo",
   "caption": "Wat Pho stupas",
   "credit": "Alejandro Cartagena / Unsplash",
   "page": "https://unsplash.com/photos/ornate-stupas-at-wat-pho-bangkok-qeibBI7w4fQ"
  },
  {
   "file": "03 Photo - Wat Benchamabophit.jpg",
   "use": "Photo",
   "caption": "Wat Benchamabophit",
   "credit": "Joshua Rawson-Harris / Unsplash",
   "page": "https://unsplash.com/photos/wat-benchamabophit-temple-in-bangkok-S4ZkQykkeRs"
  },
  {
   "file": "04 Photo - Golden temple at sunset.jpg",
   "use": "Photo",
   "caption": "Golden temple at sunset",
   "credit": "Haley Hong / Unsplash",
   "page": "https://unsplash.com/photos/golden-temple-illuminated-against-a-colorful-sunset-sky-BVB6A30FI4c"
  },
  {
   "file": "05 Photo spot - Mahanakhon SkyWalk (stand-in) - City lights.jpg",
   "use": "Photo spot - Mahanakhon SkyWalk (stand-in)",
   "caption": "City lights",
   "credit": "Joshua Rawson-Harris / Unsplash",
   "page": "https://unsplash.com/photos/time-lapse-photography-of-city-during-night-time-OPgbOmCAHSM"
  },
  {
   "file": "06 Photo - Boats on the river.jpg",
   "use": "Photo",
   "caption": "Boats on the river",
   "credit": "Vasant Jain / Unsplash",
   "page": "https://unsplash.com/photos/two-boats-floating-on-the-water-in-front-of-a-tall-building-M5EYTUbmMgc"
  }
 ],
 "Phu Quoc": [
  {
   "file": "01 Cover - Palm beach.jpg",
   "use": "Cover",
   "caption": "Palm beach",
   "credit": "Vivu Vietnam / Unsplash",
   "page": "https://unsplash.com/photos/a-beach-with-palm-trees-and-a-white-sand-beach-r6CIzamxaek"
  },
  {
   "file": "02 Photo spot - Hon Thom cable car - Cable car over the sea.jpg",
   "use": "Photo spot - Hon Thom cable car",
   "caption": "Cable car over the sea",
   "credit": "Abdullah Ahmad / Unsplash",
   "page": "https://unsplash.com/photos/cable-car-over-the-sea-with-coastal-city-view-wkyjTXvIQIs"
  },
  {
   "file": "03 Photo spot - Sunset Town - Clock tower at sunset.jpg",
   "use": "Photo spot - Sunset Town",
   "caption": "Clock tower at sunset",
   "credit": "Vivu Vietnam / Unsplash",
   "page": "https://unsplash.com/photos/a-tall-clock-tower-stands-by-the-ocean-at-sunset-PQkB0dX4BZw"
  },
  {
   "file": "04 Photo - Coastal town.jpg",
   "use": "Photo",
   "caption": "Coastal town",
   "credit": "Khai Hoan Chu / Unsplash",
   "page": "https://unsplash.com/photos/coastal-town-with-a-sandy-beach-and-turquoise-ocean-3QWCNfJMbf4"
  },
  {
   "file": "05 Photo - Palms and a boat.jpg",
   "use": "Photo",
   "caption": "Palms and a boat",
   "credit": "Vivu Vietnam / Unsplash",
   "page": "https://unsplash.com/photos/a-beach-with-palm-trees-and-a-boat-in-the-water-IVJVh1v1PVs"
  },
  {
   "file": "06 Photo - Italian-style buildings.jpg",
   "use": "Photo",
   "caption": "Italian-style buildings",
   "credit": "Vivu Vietnam / Unsplash",
   "page": "https://unsplash.com/photos/italian-style-buildings-with-a-clock-tower-at-sunset-ntDRml5KaDI"
  }
 ],
 "Bali": [
  {
   "file": "01 Cover - Tegallalang rice terraces.jpg",
   "use": "Cover",
   "caption": "Tegallalang rice terraces",
   "credit": "Niklas Weiss / Unsplash",
   "page": "https://unsplash.com/photos/rice-terraces-in-tegelalang-bali--2WlTWZLnRc"
  },
  {
   "file": "02 Photo spot - Kelingking Beach viewpoint - Nusa Penida cliffs.jpg",
   "use": "Photo spot - Kelingking Beach viewpoint",
   "caption": "Nusa Penida cliffs",
   "credit": "Alfiano Sutianto / Unsplash",
   "page": "https://unsplash.com/photos/beach-and-limestone-cliffs-in-nusa-penida-exFdOWkYBQw"
  },
  {
   "file": "03 Photo spot - Tanah Lot (stand-in) - Temple on a rock at sunset.jpg",
   "use": "Photo spot - Tanah Lot (stand-in)",
   "caption": "Temple on a rock at sunset",
   "credit": "Ishaan Sen / Unsplash",
   "page": "https://unsplash.com/photos/temple-on-a-rock-arch-over-the-ocean-at-sunset-OQRkj2erTPI"
  },
  {
   "file": "04 Photo - Ulun Danu Bratan.jpg",
   "use": "Photo",
   "caption": "Ulun Danu Bratan",
   "credit": "Katarzyna Zygnerska / Unsplash",
   "page": "https://unsplash.com/photos/pura-ulun-danu-bratan-temple-bali-Y0UUhY1V7Po"
  },
  {
   "file": "05 Photo - Temple reflection.jpg",
   "use": "Photo",
   "caption": "Temple reflection",
   "credit": "Aron Visuals / Unsplash",
   "page": "https://unsplash.com/photos/temple-reflecting-in-bali-lake-1kdIG_258bU"
  },
  {
   "file": "06 Photo - Balinese ceremony.jpg",
   "use": "Photo",
   "caption": "Balinese ceremony",
   "credit": "Eyestetix Studio / Unsplash",
   "page": "https://unsplash.com/photos/people-in-traditional-balinese-attire-carrying-ceremonial-figures-kv0pMXztQzs"
  }
 ],
 "Dubai": [
  {
   "file": "01 Cover + Photo spot - Dubai Fountain from the bridge (stand-in) - Burj Khalifa at night.jpg",
   "use": "Cover + Photo spot - Dubai Fountain from the bridge (stand-in)",
   "caption": "Burj Khalifa at night",
   "credit": "ZQ Lee / Unsplash",
   "page": "https://unsplash.com/photos/burj-khalifa-skyline-in-dubai-DcyL0IoCY0A"
  },
  {
   "file": "02 Photo spot - Dubai Marina walk - Towers reflected.jpg",
   "use": "Photo spot - Dubai Marina walk",
   "caption": "Towers reflected",
   "credit": "Dawid Tkocz / Unsplash",
   "page": "https://unsplash.com/photos/modern-skyscrapers-reflect-on-the-water-in-a-city-xVhRYQWwgZ0"
  },
  {
   "file": "03 Photo - Dubai Frame.jpg",
   "use": "Photo",
   "caption": "Dubai Frame",
   "credit": "Ahmed Aldaie / Unsplash",
   "page": "https://unsplash.com/photos/dubai-frame-in-dubai-city-lVSrpZ-0B8o"
  },
  {
   "file": "04 Photo - Boat and palms.jpg",
   "use": "Photo",
   "caption": "Boat and palms",
   "credit": "Nejc Soklič / Unsplash",
   "page": "https://unsplash.com/photos/boat-on-water-with-palm-trees-and-modern-building-2V1vdoYkSik"
  },
  {
   "file": "05 Photo - Burj Khalifa above the highway.jpg",
   "use": "Photo",
   "caption": "Burj Khalifa above the highway",
   "credit": "David Rodrigo / Unsplash",
   "page": "https://unsplash.com/photos/burj-khalifa-and-highway-in-dubai-Fr6zexbmjmc"
  },
  {
   "file": "06 Photo - High-rises by the water.jpg",
   "use": "Photo",
   "caption": "High-rises by the water",
   "credit": "Wael Hneini / Unsplash",
   "page": "https://unsplash.com/photos/white-and-gray-high-rise-buildings-near-body-of-water-during-daytime-QJKEa9n3yN8"
  }
 ],
 "Rio de Janeiro": [
  {
   "file": "01 Cover - City, beach and mountains at sunset.jpg",
   "use": "Cover",
   "caption": "City, beach and mountains at sunset",
   "credit": "Rafael Peier / Unsplash",
   "page": "https://unsplash.com/photos/panoramic-view-of-a-city-beach-and-mountains-at-sunset--doDElRX0_o"
  },
  {
   "file": "02 Photo spot - Mirante Dona Marta (stand-in) - Christ the Redeemer at sunset.jpg",
   "use": "Photo spot - Mirante Dona Marta (stand-in)",
   "caption": "Christ the Redeemer at sunset",
   "credit": "Alan Aprilio / Unsplash",
   "page": "https://unsplash.com/photos/christ-the-redeemer-statue-overlooking-rio-de-janeiro-at-sunset-zUJFq4YOYIQ"
  },
  {
   "file": "03 Photo - Sugarloaf cable car.jpg",
   "use": "Photo",
   "caption": "Sugarloaf cable car",
   "credit": "Davi Costa / Unsplash",
   "page": "https://unsplash.com/photos/white-cable-car-traversing-on-top-of-hills-overlooking-city-by-bay-cG2JQnPfmAw"
  },
  {
   "file": "04 Photo - Copacabana promenade.jpg",
   "use": "Photo",
   "caption": "Copacabana promenade",
   "credit": "Luis Diego Aguilar / Unsplash",
   "page": "https://unsplash.com/photos/copacabana-promenade-and-palm-trees-DEnsSdJHVkk"
  },
  {
   "file": "05 Photo spot - Arpoador rock at sunset (stand-in) - Beach and mountains.jpg",
   "use": "Photo spot - Arpoador rock at sunset (stand-in)",
   "caption": "Beach and mountains",
   "credit": "Felipe Coelho / Unsplash",
   "page": "https://unsplash.com/photos/coastal-city-with-beach-and-mountains-under-blue-sky-dF7zh0FHCSM"
  },
  {
   "file": "06 Photo - Selaron Steps tiles.jpg",
   "use": "Photo",
   "caption": "Selaron Steps tiles",
   "credit": "Thales Botelho de Sousa / Unsplash",
   "page": "https://unsplash.com/photos/red-blue-and-yellow-concrete-wall-9e0dAX1bUsA"
  }
 ],
 "Bariloche": [
  {
   "file": "01 Cover - Lake, forest and mountains.jpg",
   "use": "Cover",
   "caption": "Lake, forest and mountains",
   "credit": "Delfina Iacub / Unsplash",
   "page": "https://unsplash.com/photos/green-trees-near-lake-and-mountain-under-blue-sky-during-daytime-zsgJdHDP4IE"
  },
  {
   "file": "02 Photo spot - Cerro Campanario summit (stand-in) - Islets from above.jpg",
   "use": "Photo spot - Cerro Campanario summit (stand-in)",
   "caption": "Islets from above",
   "credit": "Emilio Luján / Unsplash",
   "page": "https://unsplash.com/photos/aerial-photography-of-islets-under-a-calm-blue-sky-during-daytime-HhobdGoYzaA"
  },
  {
   "file": "03 Photo spot - Llao Llao bay (stand-in) - Lake under mountains.jpg",
   "use": "Photo spot - Llao Llao bay (stand-in)",
   "caption": "Lake under mountains",
   "credit": "Delfina Iacub / Unsplash",
   "page": "https://unsplash.com/photos/lake-near-mountain-under-blue-sky-during-daytime--e5a-YQshKI"
  },
  {
   "file": "04 Photo - Cathedral and mountains.jpg",
   "use": "Photo",
   "caption": "Cathedral and mountains",
   "credit": "Luís Lança / Unsplash",
   "page": "https://unsplash.com/photos/a-church-in-the-middle-of-a-city-with-mountains-in-the-background-cfOsubKftvM"
  },
  {
   "file": "05 Photo - Snowboarding.jpg",
   "use": "Photo",
   "caption": "Snowboarding",
   "credit": "Federico Persiani / Unsplash",
   "page": "https://unsplash.com/photos/man-doing-snowboarding-XvPuZ2Q71GA"
  },
  {
   "file": "06 Photo - Mountain from above.jpg",
   "use": "Photo",
   "caption": "Mountain from above",
   "credit": "Thayran Melo / Unsplash",
   "page": "https://unsplash.com/photos/high-angle-photo-of-mountain-K_zV9qD53ZY"
  }
 ],
 "Oaxaca": [
  {
   "file": "01 Cover - Papel picado at sunset.jpg",
   "use": "Cover",
   "caption": "Papel picado at sunset",
   "credit": "ayumi kubo / Unsplash",
   "page": "https://unsplash.com/photos/colorful-papel-picado-banners-strung-between-buildings-at-sunset-fmm-E71mpPk"
  },
  {
   "file": "02 Photo spot - Santo Domingo at dusk (stand-in) - Domed church.jpg",
   "use": "Photo spot - Santo Domingo at dusk (stand-in)",
   "caption": "Domed church",
   "credit": "ryan doyle / Unsplash",
   "page": "https://unsplash.com/photos/a-large-building-with-a-dome-and-a-courtyard-with-people-walking-around-kO-USq1pmR4"
  },
  {
   "file": "03 Photo - Pink and blue street.jpg",
   "use": "Photo",
   "caption": "Pink and blue street",
   "credit": "Roger Ce / Unsplash",
   "page": "https://unsplash.com/photos/vibrant-pink-and-blue-buildings-line-a-sunny-street-RpMms0vuYTQ"
  },
  {
   "file": "04 Photo - Woven textiles.jpg",
   "use": "Photo",
   "caption": "Woven textiles",
   "credit": "analuisa gamboa / Unsplash",
   "page": "https://unsplash.com/photos/multicolored-textiles-lot-0ohjyDUIUq0"
  },
  {
   "file": "05 Photo - Street of flags.jpg",
   "use": "Photo",
   "caption": "Street of flags",
   "credit": "Anastasiia Malai / Unsplash",
   "page": "https://unsplash.com/photos/a-street-lined-with-colorful-flags-and-buildings-8JNAY3kbfpI"
  },
  {
   "file": "06 Photo - Colonial building.jpg",
   "use": "Photo",
   "caption": "Colonial building",
   "credit": "Alex Gutiérrez / Unsplash",
   "page": "https://unsplash.com/photos/brown-concrete-building-under-blue-sky-and-white-clouds-during-daytime-JkBgLdYVQXE"
  }
 ],
 "Cusco and Machu Picchu": [
  {
   "file": "01 Cover + Photo spot - Machu Picchu guardhouse - Machu Picchu.jpg",
   "use": "Cover + Photo spot - Machu Picchu guardhouse",
   "caption": "Machu Picchu",
   "credit": "Eddie Kiszka / Unsplash",
   "page": "https://unsplash.com/photos/machu-picchu-stone-ruins-in-peru-rFESpq5MMTg"
  },
  {
   "file": "02 Photo - Llamas above the ruins.jpg",
   "use": "Photo",
   "caption": "Llamas above the ruins",
   "credit": "Cynthia Winward / Unsplash",
   "page": "https://unsplash.com/photos/llamas-overlooking-machu-picchu-stone-ruins-8gLHfiP6eKw"
  },
  {
   "file": "03 Photo - Machu Picchu in mist.jpg",
   "use": "Photo",
   "caption": "Machu Picchu in mist",
   "credit": "Nimisha Mekala / Unsplash",
   "page": "https://unsplash.com/photos/ancient-inca-citadel-of-machu-picchu-shrouded-in-mist-uSdEmUAjKhc"
  },
  {
   "file": "04 Photo - Stone window view.jpg",
   "use": "Photo",
   "caption": "Stone window view",
   "credit": "Seiji Seiji / Unsplash",
   "page": "https://unsplash.com/photos/machu-picchu-ruins-and-mountain-iyYMqhLwDQE"
  },
  {
   "file": "05 Photo - Misty mountains.jpg",
   "use": "Photo",
   "caption": "Misty mountains",
   "credit": "Willian Justen de Vasconcellos / Unsplash",
   "page": "https://unsplash.com/photos/machu-picchu-ruins-among-misty-mountains-4hMET7vYTAQ"
  },
  {
   "file": "06 Photo - Llama on a hill.jpg",
   "use": "Photo",
   "caption": "Llama on a hill",
   "credit": "Samuel Quek / Unsplash",
   "page": "https://unsplash.com/photos/a-llama-stands-on-a-grassy-hill-overlooking-mountains-XbalNTwEg0A"
  }
 ],
 "Sedona": [
  {
   "file": "01 Cover - Red rocks and trees.jpg",
   "use": "Cover",
   "caption": "Red rocks and trees",
   "credit": "Katelyn Warner / Unsplash",
   "page": "https://unsplash.com/photos/red-rock-formations-with-green-trees-under-a-blue-sky-3o_CR9Krqy4"
  },
  {
   "file": "02 Photo spot - Devil's Bridge (stand-in) - Hikers on a red-rock trail.jpg",
   "use": "Photo spot - Devil's Bridge (stand-in)",
   "caption": "Hikers on a red-rock trail",
   "credit": "Dan Begel / Unsplash",
   "page": "https://unsplash.com/photos/red-rock-formations-with-hikers-on-a-trail-y-t_WG9OZR4"
  },
  {
   "file": "03 Photo spot - Cathedral Rock at Red Rock Crossing (stand-in) - Red rocks under clouds.jpg",
   "use": "Photo spot - Cathedral Rock at Red Rock Crossing (stand-in)",
   "caption": "Red rocks under clouds",
   "credit": "Dan Begel / Unsplash",
   "page": "https://unsplash.com/photos/red-rock-formations-under-a-cloudy-sky-1kHlCK0ATlo"
  },
  {
   "file": "04 Photo - View through a cave.jpg",
   "use": "Photo",
   "caption": "View through a cave",
   "credit": "Ivy Tang / Unsplash",
   "page": "https://unsplash.com/photos/view-through-red-rock-cave-to-distant-mountains-H9RD5t34TEU"
  },
  {
   "file": "05 Photo - Rock formation.jpg",
   "use": "Photo",
   "caption": "Rock formation",
   "credit": "Justin Wolff / Unsplash",
   "page": "https://unsplash.com/photos/brown-rock-formation-near-green-trees-during-daytime-67jsEzwy7og"
  },
  {
   "file": "06 Photo - Mountains in the distance.jpg",
   "use": "Photo",
   "caption": "Mountains in the distance",
   "credit": "Edmundo Mendez, Jr. / Unsplash",
   "page": "https://unsplash.com/photos/a-scenic-view-of-mountains-and-trees-in-the-distance-dJXZAO9hVjw"
  }
 ]
}
