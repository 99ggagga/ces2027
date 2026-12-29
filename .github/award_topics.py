"""Multi-label matching for additional CES products, using only official English evidence."""
import re
import unicodedata


def normalize(s):
    return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKC', s).lower()).strip()


def classify(item, description=''):
    title = normalize(item['title'])
    text = title + ' ' + normalize(description)
    category = normalize(item['category'])
    lead = title + ' ' + normalize(re.split(r'[.!?]\s+(?=[A-Z])', description, maxsplit=1)[0])
    fields = []

    def has(pattern, source=text):
        return bool(re.search(r'\b(?:' + pattern + r')\b', source))

    # Distinguish a manufacturing process from an appliance with a steel casing.
    if has(r'steel(?:making|works| production| making| industry| (?:rolling )?(?:mills?|plants?|works?|plates?|welding|processing|manufacturing|structures?))|'
           r'(?:green|low carbon|carbon neutral|structural|high strength|electrical|hot rolled|cold rolled) steel|blast furnaces?|direct reduced iron|ironmaking|'
           r'electric arc furnaces?|continuous casting|rolling mills?|(?:structural|groove|multipass|multi pass) weld\w*'):
        fields.append('steel')

    battery = r'batter(?:y|ies)|li ion|lithium ion|sodium ion|lithium metal|rechargeable cells?|lfp|ncm|nmc'
    cell = has(battery)
    # "Uses a new electrolyte" describes a cell. "Developed a new electrolyte" describes a material.
    component = (r'anode(?:s| materials?)?|cathode(?:s| materials?)?|(?:solid state|solid|sulfide|sulphide|polymer|ceramic) electrolytes?|'
                 r'battery materials?|electrolytes?|electrode materials?|electrode slurry|binders?|separators?|current collectors?|'
                 r'conductive additives?|silicon graphite|lithium iron phosphate (?:powder|precursor)|(?:cathode|anode) active materials?')
    context = cell or has(r'silicon anodes?|cathode materials?|anode materials?|solid electrolytes?|cathode active materials?|anode active materials?|electrode binders?|solid state electrolytes?')
    active_title = context and has(component,title) and not has(r'fuel cells?|(?:battery|cell)s? (?:with|using|featuring)',title)
    accessory = has(r'battery powered|battery operated|with (?:an? )?(?:built in |internal )?(?:rechargeable |lithium ion )?battery|'
                    r'chargers?|charging|battery backup|backup battery|battery packs?|power banks?|fire|disassembly|recycling|recovery|case|cable|station',title)
    whole_cell = has(r'(?:seawater|paper|pouch|prismatic|cylindrical|lithium ion|sodium ion|solid state|rechargeable|flow|metal air|zinc air) (?:battery|cells?)',lead)
    active = active_title or (context and not whole_cell and (
        has(r'(?:is an?|develops?|developed|produces?|manufactures?|makes?|introduces?|presents?|unveils?|innovative|next generation) (?:\w+ ){0,6}(?:'+component+')',lead)
        or has(r'(?:battery|electrode|solid state|lithium ion) (?:electrolytes?|separators?|binders?|current collectors?|materials?)|'
               r'cathode (?:active )?materials?|anode (?:active )?materials?|silicon anodes?|solid electrolytes?',lead)))
    reuse = cell and has(r'second life|used (?:ev )?batter\w*|spent (?:batter\w*|cells?)|retired batter\w*|battery (?:disassembly|recycling|reuse|repurposing)|black mass')
    if not active and not accessory and (
        whole_cell or has(r'(?:secondary|lithium metal) batter(?:y|ies)|'
            r'battery cells?|cell chemistry|cell balancing|cell manufacturing|cell level diagnos\w*|battery diagnos\w*|cell degradation|battery management system')
        or (has(r'battery|batteries',title) and not reuse)
        or (cell and has(r'battery|ups',title) and has(r'lfp|lmo|ncm|nmc|lithium ion|li ion'))):
        fields.append('battery')
    if active:
        fields.append('active')

    if has(r'decarbon\w*|carbon (?:capture|removal|neutral\w*|sequestration|storage|utilization|reduction)|low carbon|net zero|ccus|'
           r'(?:green|clean|renewable) hydrogen|hydrogen (?:production|generation|fuel cells?)|electroly[sz]ers?|'
           r'(?:reduce\w*|cut\w*|lower\w*|avoid\w*|saving\w*|minimi[sz]\w*) (?:\w+ ){0,5}(?:co2|carbon emissions|greenhouse gas emissions|embodied carbon)|'
           r'(?:co2|carbon emissions) (?:capture|reduction|conversion)',lead if 'battery' in fields else text) or (
           'battery' not in fields and has('energy transition|sustainability|construction industrial tech',category) and
           has(r'energy savings?|energy efficien\w*|energy consumption|heat gain|heat ingress|solar heat|recycled plastics?|waste heat|renewable energy')):
        fields.append('carbon')
    if has(r'energy operations|power grids?|electri(?:c|cal|city) grids?|grid scale|microgrids?|smart grids?|power distribution|transmission lines?|power cables?|'
           r'long duration energy storage|photovoltaic\w*|solar (?:panels?|power|cells?|energy)|wind turbines?|'
           r'power generation|hydrogen (?:production|generation|storage|fuel cells?)|fuel cells?|electroly[sz]ers?|nuclear (?:power|energy|reactors?)|small modular reactors?|liquefied natural gas', lead if 'battery' in fields else text) or (
           not active and 'battery' not in fields and has(r'energy storage systems?|grid storage|lng terminals?|smr power')):
        fields.append('energy')

    # A cell containing lithium is distinct from mining, refining or recovering it.
    mineral = r'lithium|nickel|cobalt|graphite|manganese|copper|rare earths?|critical minerals?|critical metals?|precious metals?'
    process = r'extract\w*|mining|refin\w*|ores?|brines?|recover\w*|separation|supply chains?|recycling|purification'
    if has(r'rare earth (?:free|alternatives?|replacement)|iron nitride (?:permanent )?magnets?|'
           + rf'(?:{mineral}) (?:\w+ ){{0,5}}(?:{process})|(?:{process}) (?:\w+ ){{0,5}}(?:{mineral})') or has(r'critical minerals?|critical raw materials?',title) or (
           has(r'circuit boards?|pcbs?|e waste') and has(r'metals?|gold|resource recovery|urban mining')):
        fields.append('minerals')
    if has(r'graphene|glass interposers?|glass substrates?|metamaterials?|aerogels?|carbon fiber composites?|nanocomposites?|'
           r'(?:window|thermal|optical|conductive|insulating|photocatalytic) (?:film|coating)s?|multi layer glass'):
        fields.append('materials')
    if reuse:
        fields.append('reuse')
    if has(r'(?:ev|electric vehicle|electric car|battery) (?:\w+ ){0,3}(?:chargers?|charging|fires?|thermal runaway|firefighting)|'
           r'thermal runaway|arc faults?|overcurrent|charging stations?|charging robots?|battery safety|battery fire\w*'):
        fields.append('charging')
    # Prefer the actual application sector over an incidental AI reference.
    if (not fields or has(r'industrial ai|manufacturing ai|machine vision|ai platform|ai system',title)) and (has(r'industrial ai|manufacturing ai|industrial robots?|humanoids?|robotic (?:welding|picking|arms?|hands?)|machine vision|autonomous mobile robots?|'
           r'rack scale ai|ai diagnostic engine|ai safety operations|predictive maintenance|manufacturing execution system|ai factories|ai factory|ai supercomput\w*') or (
           has(r'artificial intelligence|robot\w*|ai|machine learning|computer vision|autonomous|lidar|predictive|edge vision',text+' '+category) and
           has(r'industr\w*|manufactur\w*|factories|factory|production lines?|assembly lines?|logistics|warehouses?|inspection|workplace|worker safety|construction sites?|semiconductor equipment|data cent(?:ers?|res?)'))):
        fields.append('ai')
    return fields
