/**
 * Every ground name in the archive, mapped to one clean record per ground. Renamed grounds share a record.
 * `home` marks the main ground of a current franchise: exactly one each.
 */
const G = (id, name, city, home = null) => ({ id, name, city, home });

const wankhede = G("wankhede-stadium", "Wankhede Stadium", "Mumbai", "MI");
const chinnaswamy = G("m-chinnaswamy-stadium", "M Chinnaswamy Stadium", "Bengaluru", "RCB");
const kotla = G("arun-jaitley-stadium", "Arun Jaitley Stadium", "Delhi", "DC");
const mohali = G("is-bindra-stadium", "IS Bindra Stadium", "Mohali");
const pune = G("mca-stadium", "MCA Stadium", "Pune");

export const VENUES = {
  "Wankhede Stadium, Mumbai": wankhede,
  "Eden Gardens, Kolkata": G("eden-gardens", "Eden Gardens", "Kolkata", "KKR"),
  "MA Chidambaram Stadium": G("ma-chidambaram-stadium", "MA Chidambaram Stadium", "Chennai", "CSK"),
  "Rajiv Gandhi International Stadium, Uppal": G("rajiv-gandhi-stadium", "Rajiv Gandhi International Stadium", "Hyderabad", "SRH"),
  "M Chinnaswamy Stadium, Bengaluru": chinnaswamy,
  "M Chinnaswamy Stadium, Bangalore": chinnaswamy,
  "Arun Jaitley Stadium": kotla,
  "Feroz Shah Kotla, Delhi": kotla,
  "Sawai Mansingh Stadium, Jaipur": G("sawai-mansingh-stadium", "Sawai Mansingh Stadium", "Jaipur", "RR"),
  "Narendra Modi Stadium, Ahmedabad": G("narendra-modi-stadium", "Narendra Modi Stadium", "Ahmedabad", "GT"),
  "Bharat Ratna Shri Atal Bihari Vajpayee Ekana Cricket Stadium, Lucknow": G("ekana-stadium", "Ekana Cricket Stadium", "Lucknow", "LSG"),
  "Maharaja Yadavindra Singh International Cricket Stadium, New Chandigarh": G("maharaja-yadavindra-singh-stadium", "Maharaja Yadavindra Singh Stadium", "New Chandigarh", "PBKS"),

  "Punjab Cricket Association Stadium, Mohali, Chandigarh": mohali,
  "Punjab Cricket Association IS Bindra Stadium, Mohali, Chandigarh": mohali,
  "Himachal Pradesh Cricket Association Stadium, Dharamsala": G("hpca-stadium", "HPCA Stadium", "Dharamsala"),
  "Barsapara Cricket Stadium, Guwahati": G("barsapara-stadium", "Barsapara Cricket Stadium", "Guwahati"),
  "Andhra Cricket Association-Visakhapatnam District Cricket Association Stadium, Visakhapatnam": G("aca-vdca-stadium", "ACA-VDCA Stadium", "Visakhapatnam"),
  "Shaheed Veer Narayan Singh International Stadium, Raipur": G("shaheed-veer-narayan-singh-stadium", "Shaheed Veer Narayan Singh Stadium", "Raipur"),
  "Dr DY Patil Sports Academy, Navi Mumbai": G("dy-patil-stadium", "DY Patil Stadium", "Navi Mumbai"),
  "Brabourne Stadium, Mumbai": G("brabourne-stadium", "Brabourne Stadium", "Mumbai"),
  "Maharashtra Cricket Association Stadium, Pune": pune,
  "Subrata Roy Sahara Stadium, Pune": pune,
  "Sardar Patel Stadium, Motera, Ahmedabad": G("sardar-patel-stadium", "Sardar Patel Stadium, Motera", "Ahmedabad"),
  "Saurashtra Cricket Association Stadium, Rajkot": G("saurashtra-stadium", "Saurashtra Cricket Association Stadium", "Rajkot"),
  "Holkar Cricket Stadium, Indore": G("holkar-stadium", "Holkar Cricket Stadium", "Indore"),
  "Green Park, Kanpur": G("green-park", "Green Park", "Kanpur"),
  "Barabati Stadium, Cuttack": G("barabati-stadium", "Barabati Stadium", "Cuttack"),
  "Vidarbha Cricket Association Stadium, Jamtha, Nagpur": G("vca-stadium", "VCA Stadium, Jamtha", "Nagpur"),
  "Nehru Stadium, Kochi": G("jawaharlal-nehru-stadium", "Jawaharlal Nehru Stadium", "Kochi"),
  "JSCA International Stadium Complex, Ranchi": G("jsca-stadium", "JSCA International Stadium", "Ranchi"),

  "Dubai International Cricket Stadium": G("dubai-stadium", "Dubai International Cricket Stadium", "Dubai"),
  "Sharjah Cricket Stadium": G("sharjah-stadium", "Sharjah Cricket Stadium", "Sharjah"),
  "Sheikh Zayed Stadium, Abu Dhabi": G("sheikh-zayed-stadium", "Sheikh Zayed Stadium", "Abu Dhabi"),

  "Newlands, Cape Town": G("newlands", "Newlands", "Cape Town"),
  "Kingsmead, Durban": G("kingsmead", "Kingsmead", "Durban"),
  "SuperSport Park, Centurion": G("supersport-park", "SuperSport Park", "Centurion"),
  "Wanderers Stadium, Johannesburg": G("wanderers", "Wanderers Stadium", "Johannesburg"),
  "St George's Park, Port Elizabeth": G("st-georges-park", "St George's Park", "Port Elizabeth"),
  "Buffalo Park, East London": G("buffalo-park", "Buffalo Park", "East London"),
  "Diamond Oval, Kimberley": G("diamond-oval", "Diamond Oval", "Kimberley"),
  "Mangaung Oval, Bloemfontein": G("mangaung-oval", "Mangaung Oval", "Bloemfontein"),
};
