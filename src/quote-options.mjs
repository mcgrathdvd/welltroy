import { coreOrderPolicy } from './core-order-policy.mjs';
// Shared by the form and the mail handler so assisted enquiries stay valid.
export const assistedChoices = [
  { slug: 'multiple-products', name: 'Multiple products' },
  { slug: 'not-sure', name: 'Not sure — help me choose' }
];

export function isHoneycombQuote(product) {
  return ['honeycomb-paper-rolls', 'colored-honeycomb-paper-rolls'].includes(product);
}

export function honeycombQuoteQuantity(product, rolls) {
  if (!isHoneycombQuote(product) || !/^[1-9][0-9]{0,7}$/.test(rolls ?? '')) return '';
  const count = Number(rolls);
  if (count > 10_000_000) return '';
  return count === 1 ? '1 roll' : `${count} rolls`;
}

export function selectionGuidance(slug) {
  if (slug === 'multiple-products') return {
    help: 'List each product, size and quantity in the requirements below.',
    quantity: 'e.g. 1,000 poly mailers + 500 garment bags',
    quantityHelp: 'Give quantities by product, or write “See requirements below”.',
    message: 'Products and requirements *',
    placeholder: 'List each product separately. Example: 500 frosted garment slider bags plus 1,000 PE poly mailers. Include folded garment dimensions, usable bag sizes if known, material, logo printing and quantity for each size/design. We can help choose the inner and outer sizes.',
    required: true
  };
  if (slug === 'not-sure') return {
    help: 'Describe what you need to pack and we can help compare suitable formats.',
    quantity: 'Estimated quantity, or “Not sure”',
    quantityHelp: 'An estimate is enough. Write “Not sure” if you need guidance.',
    message: 'What do you need to pack? *',
    placeholder: 'Tell us about your goods, approximate size or weight, shipping or retail use, and any branding needs.',
    required: true
  };
  if (slug === 'kraft-padded-mailers') return {
    help: 'Plain kraft-paper exterior. Tell us what you are packing and any cushioning needs so we can confirm the proposed lining.',
    sizePlaceholder: 'e.g. 25 × 32 cm usable inner space',
    sizeHelp: 'Enter usable inner width × length with units. In the requirements below, note the usable opening and any lining preference.',
    quantity: 'e.g. 500 pieces, or Not sure',
    quantityHelp: 'From 500 pieces for eligible specifications. List quantities by size and design.',
    message: 'Product specifications and printing requirements',
    placeholder: 'Include packed item dimensions and weight, required opening, lining or cushioning preferences, flap and seal, artwork and carton packing needs.',
    required: false
  };
  const core = {
    'zipper-bags': {
      help: 'For folded clothing: frosted is the main finish; clear bags are also available. Slider zippers are the primary closure. Add a separate outer mailer for shipping.',
      placeholder: 'Folded garment width × length × thickness, with units; frosted or clear; slider zipper or another closure request; PE/PVC preference or ask for advice; logo and quantity by size/design. Include any inner-space target, inserts, warning text and required arrival date.'
    },
    'poly-mailers': {
      help: 'PE outer shipping bags with a self-adhesive peel-and-seal flap. Measure the complete packed order, including any garment inner bag.',
      placeholder: 'Packed item dimensions and weight; model or usable inner-size target; PE single-wall thickness if known; flap, color, logo and quantity by size/design. Include inner bags or inserts, destination and required arrival date.'
    },
    'poly-bubble-mailers': {
      help: 'LDPE plastic bubble mailers with peel-and-seal closure. Specify usable inner space and cushioning separately from the catalogue outer size.',
      placeholder: 'Packed item dimensions, weight and fragility; usable opening and inner size if known; bubble cushioning and closure; color, logo and quantity by size/design. State thickness units and measurement method if requesting a specific value.'
    },
    'metallic-bubble-mailers': {
      help: 'Compare the actual metallic or holographic finish, bubble construction, usable space and print compatibility for your order.',
      placeholder: 'Metallic or holographic finish reference; packed item dimensions and weight; usable inner-size target; artwork, print sides and quantity by size/design. Ask for a sample of the offered finish and confirm delivery scope.'
    },
    'yellow-kraft-bubble-mailers': {
      help: 'Kraft-paper exterior with bubble cushioning and peel-and-seal closure. Request usable inner dimensions for your complete packed item.',
      placeholder: 'Packed item dimensions, weight and protection needs; usable inner-size target; kraft paper and bubble lining requirements; flap, logo and quantity by size/design. Include destination and required arrival date.'
    }
  };
  if (Object.hasOwn(core, slug)) return {
    ...core[slug],
    quantity: 'e.g. 500 pieces, or Not sure',
    quantityHelp: coreOrderPolicy.quantityHelp,
    message: 'Product specifications and printing requirements',
    required: false
  };
  if (isHoneycombQuote(slug)) return {
    help: 'Confirm the roll width, unexpanded length and paper specification for your wrapping trial.',
    sizePlaceholder: 'e.g. 38 cm wide × 50 m unexpanded',
    sizeHelp: 'State the preferred roll width and unexpanded length with units. Confirm availability for that combination.',
    quantity: 'e.g. 1 roll',
    quantityHelp: 'Honeycomb paper starts at 1 roll (1 pc). Enter the quantity in rolls.',
    message: 'Roll specifications and packing requirements',
    placeholder: 'Include the preferred color, paper weight, any interleaf or dispenser needs, and measured paper used per packed item if available.',
    required: false
  };
  if (slug === 'thermal-labels') return {
    help: 'Give your printer model and current media reference so we can check the proposed label specification.',
    sizePlaceholder: 'e.g. 100 × 150 mm (across × along feed)',
    sizeHelp: 'Enter label width across the feed and length along the feed. You can include a catalogue TL reference.',
    quantity: 'e.g. 40 rolls × 500 labels',
    quantityHelp: 'Specify rolls or fanfold packs and labels per unit; the sales unit will be confirmed.',
    message: 'Printer, media and application requirements',
    placeholder: 'Include printer model, print mode, gap or black-mark sensing, roll core and outer diameter or fanfold format, application surface and temperature.',
    required: false
  };
  if (['stand-up-pouches', 'custom-stand-up-pouches', 'printed-snack-pouches', 'white-nut-pouches'].includes(slug)) return {
    help: 'Tell us what goes in the pouch and how you plan to fill and seal it. If you have made a filled sample, include its dimensions or reference.',
    sizePlaceholder: 'e.g. 160 × 230 mm + 80 mm bottom gusset',
    sizeHelp: 'Give width, total height and bottom gusset with units. State whether the gusset is folded or fully open, or enter the catalogue reference.',
    quantity: 'e.g. 2,000 pouches per artwork version',
    quantityHelp: 'List pieces per size and artwork version. Confirm the minimum for the proposed structure and print route.',
    message: 'Contents, filling and sealing requirements',
    placeholder: 'Include contents, fill weight or volume, headspace, filling method, initial seal, zipper or window, storage and shelf-life target, and any documentation required for your destination.',
    required: false
  };
  if (slug === 'kraft-paper-bags' || slug === 'paper-gift-bags') return {
    help: 'Share the complete packed purchase or gift kit, including its box or tissue, and the maximum weight the bag will carry.',
    sizePlaceholder: 'e.g. 25 × 12 × 30 cm (width × depth × height)',
    sizeHelp: 'Enter your target width, formed base depth and height with units, or give a catalogue reference. Include the packed item dimensions separately.',
    quantity: 'e.g. 1,000 bags per size and design',
    quantityHelp: 'List quantities by size, color and artwork. For event orders, give the split by delivery location and the required arrival date.',
    message: 'Packed load, handles and printing requirements',
    placeholder: 'Include packed item dimensions and maximum weight, handle preference, any reinforcement, paper color, artwork and required arrival date. Tell us if you need a loaded sample.',
    required: false
  };
  return {
    help: 'Choose a product, or select an assisted enquiry above if you need help.',
    quantity: 'e.g. 1,000 pieces',
    quantityHelp: 'Most bags and mailers start at 500 pieces. An estimate is welcome.',
    message: 'Packaging and printing requirements',
    placeholder: 'Tell us what you are packing, preferred material, colors, logo printing and required schedule.',
    required: false
  };
}
