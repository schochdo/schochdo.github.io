"""Static station, tunnel, canal, and reservoir configuration registries."""

USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 (DAT1001-Research)"

USGS_STREAMFLOW_SITES = {
    # Mainstem Sentinel Gauges
    "09010500": "Colorado River below Baker Gulch nr Grand Lake, CO (Headwaters)",
    "09034250": "Colorado River at Windy Gap near Granby, CO",
    "09058000": "Colorado River near Kremmling, CO",
    "09070500": "Colorado River near Dotsero, CO (Shoshone Call Gage)",
    "09085100": "Colorado River below Glenwood Springs, CO",
    "09095500": "Colorado River near Cameo, CO",
    "09163500": "Colorado River near CO-UT State Line",
    "09180500": "Colorado River near Cisco, UT",
    "09380000": "Colorado River at Lees Ferry, AZ",
    "09402500": "Colorado River near Grand Canyon, AZ (Phantom Ranch)",
    "09404200": "Colorado River above Diamond Creek near Peach Springs, AZ",
    "09429100": "Colorado River below Palo Verde Dam, AZ-CA",
    "09429500": "Colorado River below Imperial Dam, AZ-CA",
    
    # Major Upper Basin Tributaries & Confluences
    "09188500": "Green River at Warren Bridge, near Daniel, WY",
    "09209400": "Green River near La Barge, WY",
    "09211200": "Green River below Fontenelle Reservoir, WY",
    "09217000": "Green River near Green River, WY",
    "09234500": "Green River near Greendale, UT (Flaming Gorge Dam)",
    "09251000": "Yampa River near Maybell, CO",
    "09260050": "Yampa River at Deerlodge Park, CO",
    "09261000": "Green River near Jensen, UT (below Yampa)",
    "09272400": "Green River at Ouray, UT",
    "09306500": "White River near Watson, UT",
    "09302000": "Duchesne River near Randlett, UT",
    "09285900": "Strawberry River at Pinnacles near Fruitland, UT",
    "09288180": "Strawberry River near Duchesne, UT",
    "09314500": "Price River at Woodside, UT",
    "09315000": "Green River at Green River, UT",
    "09328500": "San Rafael River near Green River, UT",
    "09333500": "Dirty Devil River near Hanksville, UT",
    "09337500": "Escalante River near Escalante, UT",
    "09114500": "Gunnison River near Gunnison, CO (Headwaters)",
    "09128000": "Gunnison River below Gunnison Tunnel, CO",
    "09152500": "Gunnison River near Grand Junction, CO",
    "09166500": "Dolores River at Dolores, CO (Headwaters)",
    "09169500": "Dolores River at Bedrock, CO (McPhee Dam Release)",
    "09180000": "Dolores River near Cisco, UT",
    "09342500": "San Juan River at Pagosa Springs, CO (Headwaters)",
    "09355500": "San Juan River near Archuleta, NM (Navajo Dam)",
    "09364500": "Animas River at Farmington, NM",
    "09365000": "San Juan River at Farmington, NM",
    "09368000": "San Juan River at Shiprock, NM",
    "09379500": "San Juan River near Bluff, UT",
    
    # Headwaters & West Slope Tributaries
    "09033300": "Fraser River below Crooked Creek at Tabernash, CO",
    "09037500": "Williams Fork near Parshall, CO",
    "09041400": "Muddy Creek below Wolford Mountain Reservoir, CO",
    "09046600": "Blue River near Dillon, CO (Breckenridge Inflow)",
    "09050700": "Blue River below Dillon, CO (Dillon Dam Release)",
    "09080400": "Fryingpan River near Ruedi, CO",
    "09085000": "Roaring Fork River at Glenwood Springs, CO",
    "09070000": "Eagle River below Gypsum, CO",
    "09057500": "Blue River below Green Mtn Reservoir, CO",
    "09149500": "Uncompahgre River at Delta, CO",
    "09260000": "Little Snake River near Lily, CO",
    "09304500": "White River near Meeker, CO",
    
    # Grand Canyon, Desert & Lower Basin Tributaries
    "09382000": "Paria River at Lees Ferry, AZ",
    "09384000": "Little Colorado River above Lyman Lake near St. Johns, AZ",
    "09402000": "Little Colorado River near Cameron, AZ",
    "09403850": "Kanab Creek above the mouth near Supai, AZ",
    "09404115": "Havasu Creek above the mouth, near Supai, AZ",
    "09406000": "Virgin River at Virgin, UT",
    "09415000": "Virgin River at Littlefield, AZ",
    "09419000": "Muddy River near Glendale, NV",
    "09426000": "Bill Williams River below Alamo Dam, AZ",
    "09466500": "Gila River at Calva, AZ (San Carlos Inflow)",
    "09469500": "Gila River below Coolidge Dam, AZ",
    "09471000": "San Pedro River at Charleston, AZ",
    "09474000": "Gila River at Kelvin, AZ",
    "09514100": "Gila River at Estrella Parkway near Goodyear, AZ",
    "09519800": "Gila River below Painted Rock Dam, AZ",
    "09520500": "Gila River near Dome, AZ",
    "09498500": "Salt River near Roosevelt, AZ",
    "09502000": "Salt River below Stewart Mountain Dam, AZ",
    "09512165": "Salt River at Priest Drive near Phoenix, AZ",
    "09506000": "Verde River near Camp Verde, AZ",
    "09510000": "Verde River below Bartlett Dam, AZ",
    "09511300": "Verde River near Scottsdale, AZ",
    
    # Major Conveyance / Diversion Canal
    "09527700": "All-American Canal near Imperial Dam"
}

USGS_DAILY_CANAL_SITES = {
    "09424150": "Colorado River Aqueduct near Parker Dam",
    "09426650": "Central Arizona Project Canal at Havasu Pumping Plant",
    "09522000": "Canal Alimentador Central (Central Feeder Canal at Morelos Dam)"
}

MONTHLY_USGS_SITES = {"09426650", "09522000"}

CDWR_TUNNELS = {
    "ADATUNCO": {
        "name": "Alva B. Adams Tunnel",
        "destination": "Grand Lake -> Estes Park / Northern Water",
        "capacity_cfs": 1020,
        "lat": 40.3283,
        "lon": -105.5786
    },
    "MOFTUNCO": {
        "name": "Moffat Water Tunnel",
        "destination": "Fraser River -> Gross Reservoir / Denver Water",
        "capacity_cfs": 1280,
        "lat": 39.9022,
        "lon": -105.6433
    },
    "ROBTUNCO": {
        "name": "Harold D. Roberts Tunnel",
        "destination": "Dillon Reservoir -> South Platte / Denver Water",
        "capacity_cfs": 1020,
        "lat": 39.4633,
        "lon": -105.6797
    },
    "BOUTUNCO": {
        "name": "Charles H. Boustead Tunnel",
        "destination": "Fryingpan -> Arkansas Basin / Aurora",
        "capacity_cfs": 945,
        "lat": 39.2619,
        "lon": -106.5297
    },
    "HOMTUNCO": {
        "name": "Homestake Tunnel",
        "destination": "Homestake Reservoir -> Turquoise Lake / Aurora & Colorado Springs",
        "capacity_cfs": 700,
        "lat": 39.2950,
        "lon": -106.3800
    },
    "TWITUNCO": {
        "name": "Twin Lakes Tunnel (Independence Pass)",
        "destination": "Roaring Fork -> Twin Lakes / Arkansas Basin",
        "capacity_cfs": 625,
        "lat": 39.0760,
        "lon": -106.5350
    }
}

USBR_UC_CSV_JOBS = {
    "powell_af": "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/919/csv/17.csv",
    "powell_elev": "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/919/csv/49.csv",
    "mead_af": "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/921/csv/17.csv",
    "mead_elev": "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/921/csv/49.csv",
    "fg_af": "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/917/csv/17.csv",
    "fg_elev": "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/917/csv/49.csv",
    "nav_af": "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/920/csv/17.csv",
    "nav_elev": "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/920/csv/49.csv",
    "bm_af": "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/913/csv/17.csv",
    "bm_elev": "https://www.usbr.gov/uc/water/hydrodata/reservoir_data/913/csv/49.csv"
}

FRONT_RANGE_RESERVOIRS = [
    {
        "id": "lake_granby",
        "abbrev": "GRARESCO",
        "name": "Lake Granby",
        "river": "Upper Colorado River (Grand County, CO)",
        "capacity_af": 539800.0,
        "full_pool_elev": 8280.0,
        "operator": "USBR / Northern Water",
        "role": "C-BT Project Primary Storage -> Adams Tunnel",
        "lat": 40.1488,
        "lon": -105.8675
    },
    {
        "id": "dillon_reservoir",
        "abbrev": "DILRESCO",
        "name": "Dillon Reservoir",
        "river": "Blue River (Summit County, CO)",
        "capacity_af": 257114.0,
        "full_pool_elev": 9017.0,
        "operator": "Denver Water",
        "role": "Primary West Slope Storage -> Roberts Tunnel to Denver",
        "lat": 39.6183,
        "lon": -106.0656
    },
    {
        "id": "green_mountain",
        "abbrev": "GRERESCO",
        "name": "Green Mountain Reservoir",
        "river": "Blue River (Summit/Grand County, CO)",
        "capacity_af": 153639.0,
        "full_pool_elev": 7950.0,
        "operator": "USBR",
        "role": "West Slope Compensatory Storage (C-BT Replacement)",
        "lat": 39.8783,
        "lon": -106.3298
    },
    {
        "id": "homestake_reservoir",
        "abbrev": "HOMRESCO",
        "name": "Homestake Reservoir",
        "river": "Homestake Creek / Eagle River (Eagle County, CO)",
        "capacity_af": 43600.0,
        "full_pool_elev": 10260.0,
        "operator": "Aurora & Colorado Springs Utilities",
        "role": "Homestake Project Storage -> Homestake Tunnel to Arkansas Basin",
        "lat": 39.3550,
        "lon": -106.4700
    }
]
