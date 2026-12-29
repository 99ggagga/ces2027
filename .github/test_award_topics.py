"""Regression checks for the field filters, independent of the live CES listings."""
from award_topics import classify


def check(title, expected, body='', category=''):
    found = classify({'title': title, 'category': category}, body)
    assert set(found) == set(expected.split()) and len(found) == len(set(found)), (title, found, expected)


check('Silicon anode for lithium-ion cells', 'active')
check('Sulfide solid electrolyte', 'active')
check('Dry electrode binder for batteries', 'active')
check('High-nickel cathode active material', 'active')
check('Ceramic separator for lithium ion batteries', 'active')
check('Solid-state battery cell with a silicon anode', 'battery')
check('Seawater battery', 'battery', 'Conventional cells rely on critical minerals. This battery uses seawater as its electrolyte.')
check('Lithium recovery from brine', 'minerals')
check('Low-carbon steel production', 'steel carbon')
check('Hydrogen fuel cell for backup power', 'carbon energy')
check('Second-life battery diagnostics', 'battery reuse')
check('EV charging robot', 'charging')
check('Inspection platform', 'ai', 'AI detects defects on a factory production line.')
check('Glass interposer for AI chips', 'materials')
check('Travel speaker with a rechargeable battery', '', 'Its stainless steel case resists water.')
check('Wireless headphones', '', 'Battery life is 48 hours.', 'Artificial Intelligence')
check('Kitchen mixer', '', 'This mixer has a stainless steel blade.')
print('Award topic checks passed')
