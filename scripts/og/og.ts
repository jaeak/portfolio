import { mount } from "../../src/lib/carCloud"

// Same car as the hero: a little bigger, centred on the text block, clear of the name.
mount(document.getElementById("car")!, { centreX: 0.745, centreY: 0.5, widthShare: 0.56, full: true })
