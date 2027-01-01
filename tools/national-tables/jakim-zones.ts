/**
 * JAKIM's e-Solat zones — the 69 areas Malaysia publishes a timetable for —
 * each with the towns it names on
 * www.e-solat.gov.my, placed on the map so the phone can pick the zone a
 * reader is in by the nearest town. Coordinates are the town centres, to
 * two decimals: a zone is tens of kilometres across, so that is enough.
 *
 * The zone's numeric id is what the dataset and the app key files by, and
 * belongs to its towns for good; the code is what the site is asked for, and
 * does not. On 1 January 2027 Selangor went from three zones to nine and
 * Sarawak from nine to twelve, and the codes were dealt out again: SWK08 had
 * been Kuching and became Sibu, whose Maghrib is nine minutes before
 * Kuching's. So an id stays with its towns and its code is changed (53 is
 * Kuching: SWK08, now SWK12), and an installed app, which picks an id by the
 * nearest town it was built with, is given that town's times. A new zone takes
 * the next free id. `listed` is how the site names the zone: the builder reads
 * the site's list at each run and refuses when one no longer matches
 * (`listChanges`), because a code that means another place answers as well as
 * before.
 */
/**
 * A town: name, latitude, longitude, and metres above sea level — kept only
 * for the summit zones (Gunung Jerai, Genting, the Cameron Highlands, Bukit
 * Larut, Kinabalu), whose times JAKIM computes at altitude; every other
 * zone is computed at sea level whatever the town's height, and carries 0.
 */
export type JakimZone = {
  id: number;
  /** The id its towns had before the zone was made: its days until then are that one's. */
  before?: number;
  code: string;
  state: string;
  listed: string;
  towns: [string, number, number, number][];
};

export const JAKIM_ZONES: readonly JakimZone[] = [
  { id: 1, code: 'JHR01', state: 'Johor', listed: 'Pulau Aur dan Pulau Pemanggil', towns: [['Pulau Aur', 2.45, 104.52, 0], ['Pulau Pemanggil', 2.58, 104.33, 0]] },
  { id: 2, code: 'JHR02', state: 'Johor', listed: 'Johor Bahru, Kota Tinggi, Mersing, Kulai', towns: [['Johor Bahru', 1.4927, 103.7414, 0], ['Kota Tinggi', 1.7381, 103.8999, 0], ['Mersing', 2.4312, 103.8405, 0], ['Kulai', 1.6561, 103.6032, 0]] },
  { id: 3, code: 'JHR03', state: 'Johor', listed: 'Kluang, Pontian', towns: [['Kluang', 2.0251, 103.3328, 0], ['Pontian', 1.4866, 103.3894, 0]] },
  { id: 4, code: 'JHR04', state: 'Johor', listed: 'Batu Pahat, Muar, Segamat, Gemas Johor, Tangkak', towns: [['Batu Pahat', 1.8548, 102.9325, 0], ['Muar', 2.0442, 102.5689, 0], ['Segamat', 2.5148, 102.8158, 0], ['Tangkak', 2.2673, 102.5453, 0], ['Gemas', 2.5766, 102.611, 0]] },
  { id: 5, code: 'KDH01', state: 'Kedah', listed: 'Kota Setar, Kubang Pasu, Pokok Sena (Daerah Kecil)', towns: [['Alor Setar', 6.1248, 100.3678, 0], ['Jitra', 6.2641, 100.4214, 0], ['Pokok Sena', 6.17, 100.517, 0]] },
  { id: 6, code: 'KDH02', state: 'Kedah', listed: 'Kuala Muda, Yan, Pendang', towns: [['Sungai Petani', 5.647, 100.487, 0], ['Yan', 5.8, 100.38, 0], ['Pendang', 5.996, 100.475, 0]] },
  { id: 7, code: 'KDH03', state: 'Kedah', listed: 'Padang Terap, Sik', towns: [['Kuala Nerang', 6.259, 100.608, 0], ['Sik', 5.816, 100.738, 0]] },
  { id: 8, code: 'KDH04', state: 'Kedah', listed: 'Baling', towns: [['Baling', 5.677, 100.918, 0]] },
  { id: 9, code: 'KDH05', state: 'Kedah', listed: 'Bandar Baharu, Kulim', towns: [['Kulim', 5.365, 100.562, 0], ['Bandar Baharu', 5.134, 100.492, 0]] },
  { id: 10, code: 'KDH06', state: 'Kedah', listed: 'Langkawi', towns: [['Langkawi', 6.35, 99.8, 0]] },
  { id: 11, code: 'KDH07', state: 'Kedah', listed: 'Puncak Gunung Jerai', towns: [['Gunung Jerai', 5.794, 100.433, 951]] },
  { id: 12, code: 'KTN01', state: 'Kelantan', listed: 'Bachok, Kota Bharu, Machang, Pasir Mas, Pasir Puteh, Tanah Merah, Tumpat, Kuala Krai, Mukim Chiku', towns: [['Kota Bharu', 6.1254, 102.2381, 0], ['Bachok', 6.059, 102.41, 0], ['Machang', 5.767, 102.215, 0], ['Pasir Mas', 6.049, 102.14, 0], ['Pasir Puteh', 5.833, 102.4, 0], ['Tanah Merah', 5.807, 102.148, 0], ['Tumpat', 6.198, 102.171, 0], ['Kuala Krai', 5.532, 102.2, 0]] },
  { id: 13, code: 'KTN02', state: 'Kelantan', listed: 'Gua Musang (Daerah Galas Dan Bertam), Jeli, Jajahan Kecil Lojing', towns: [['Gua Musang', 4.883, 101.967, 0], ['Jeli', 5.702, 101.843, 0], ['Lojing', 4.66, 101.53, 0]] },
  { id: 14, code: 'MLK01', state: 'Melaka', listed: 'SELURUH NEGERI MELAKA', towns: [['Melaka', 2.1896, 102.2501, 0], ['Alor Gajah', 2.381, 102.209, 0], ['Jasin', 2.31, 102.43, 0]] },
  { id: 15, code: 'NGS01', state: 'Negeri Sembilan', listed: 'Tampin, Jempol', towns: [['Tampin', 2.47, 102.23, 0], ['Bandar Seri Jempol', 2.93, 102.37, 0]] },
  { id: 16, code: 'NGS02', state: 'Negeri Sembilan', listed: 'Jelebu, Kuala Pilah, Rembau', towns: [['Kuala Klawang', 2.946, 102.07, 0], ['Kuala Pilah', 2.739, 102.248, 0], ['Rembau', 2.59, 102.092, 0]] },
  { id: 17, code: 'NGS03', state: 'Negeri Sembilan', listed: 'Port Dickson, Seremban', towns: [['Seremban', 2.7258, 101.9424, 0], ['Port Dickson', 2.5228, 101.796, 0]] },
  { id: 18, code: 'PHG01', state: 'Pahang', listed: 'Pulau Tioman', towns: [['Pulau Tioman', 2.79, 104.17, 0]] },
  { id: 19, code: 'PHG02', state: 'Pahang', listed: 'Kuantan, Pekan, Muadzam Shah', towns: [['Kuantan', 3.8077, 103.326, 0], ['Pekan', 3.49, 103.39, 0], ['Muadzam Shah', 3.053, 103.08, 0]] },
  { id: 20, code: 'PHG03', state: 'Pahang', listed: 'Jerantut, Temerloh, Maran, Bera, Chenor, Jengka', towns: [['Jerantut', 3.936, 102.362, 0], ['Temerloh', 3.45, 102.417, 0], ['Maran', 3.58, 102.77, 0], ['Bera', 3.19, 102.53, 0], ['Jengka', 3.75, 102.55, 0]] },
  { id: 21, code: 'PHG04', state: 'Pahang', listed: 'Bentong, Lipis, Raub', towns: [['Bentong', 3.522, 101.908, 0], ['Kuala Lipis', 4.184, 102.047, 0], ['Raub', 3.793, 101.857, 0]] },
  { id: 22, code: 'PHG05', state: 'Pahang', listed: 'Genting Sempah, Janda Baik, Bukit Tinggi', towns: [['Genting Sempah', 3.373, 101.776, 813], ['Janda Baik', 3.33, 101.87, 487], ['Bukit Tinggi', 3.37, 101.83, 555]] },
  { id: 23, code: 'PHG06', state: 'Pahang', listed: 'Cameron Highlands, Genting Higlands, Bukit Fraser', towns: [['Tanah Rata', 4.47, 101.38, 1437], ['Genting Highlands', 3.423, 101.793, 1758], ['Bukit Fraser', 3.713, 101.738, 1219]] },
  { id: 24, code: 'PHG07', state: 'Pahang', listed: 'Daerah Rompin, (Mukim Rompin, Mukim Endau, Mukim Pontian)', towns: [['Kuala Rompin', 2.807, 103.489, 0], ['Endau', 2.656, 103.622, 0]] },
  { id: 25, code: 'PLS01', state: 'Perlis', listed: 'Kangar, Padang Besar, Arau', towns: [['Kangar', 6.4414, 100.1986, 0], ['Padang Besar', 6.66, 100.32, 0], ['Arau', 6.43, 100.27, 0]] },
  { id: 26, code: 'PNG01', state: 'Pulau Pinang', listed: 'Seluruh Negeri Pulau Pinang', towns: [['George Town', 5.4141, 100.3288, 0], ['Butterworth', 5.3992, 100.3638, 0], ['Bukit Mertajam', 5.363, 100.46, 0], ['Balik Pulau', 5.35, 100.23, 0]] },
  { id: 27, code: 'PRK01', state: 'Perak', listed: 'Tapah, Slim River, Tanjung Malim', towns: [['Tapah', 4.198, 101.262, 0], ['Slim River', 3.83, 101.41, 0], ['Tanjung Malim', 3.685, 101.519, 0]] },
  { id: 28, code: 'PRK02', state: 'Perak', listed: 'Kuala Kangsar, Sg. Siput , Ipoh, Batu Gajah, Kampar', towns: [['Ipoh', 4.5975, 101.0901, 0], ['Kuala Kangsar', 4.77, 100.94, 0], ['Sungai Siput', 4.82, 101.07, 0], ['Batu Gajah', 4.469, 101.04, 0], ['Kampar', 4.308, 101.154, 0]] },
  { id: 29, code: 'PRK03', state: 'Perak', listed: 'Lenggong, Pengkalan Hulu, Grik', towns: [['Gerik', 5.43, 101.13, 0], ['Lenggong', 5.11, 100.97, 0], ['Pengkalan Hulu', 5.71, 101.06, 0]] },
  { id: 30, code: 'PRK04', state: 'Perak', listed: 'Temengor, Belum', towns: [['Temengor', 5.4, 101.35, 0], ['Belum', 5.6, 101.4, 0]] },
  { id: 31, code: 'PRK05', state: 'Perak', listed: 'Kg Gajah, Teluk Intan, Bagan Datuk, Seri Iskandar, Beruas, Parit, Lumut, Sitiawan, Pulau Pangkor', towns: [['Teluk Intan', 4.025, 101.021, 0], ['Bagan Datuk', 3.984, 100.784, 0], ['Seri Iskandar', 4.36, 100.96, 0], ['Beruas', 4.5, 100.81, 0], ['Parit', 4.433, 100.89, 0], ['Lumut', 4.233, 100.63, 0], ['Sitiawan', 4.214, 100.698, 0], ['Pulau Pangkor', 4.23, 100.56, 0], ['Kampung Gajah', 4.21, 100.95, 0]] },
  { id: 32, code: 'PRK06', state: 'Perak', listed: 'Selama, Taiping, Bagan Serai, Parit Buntar', towns: [['Taiping', 4.85, 100.74, 0], ['Selama', 5.22, 100.69, 0], ['Bagan Serai', 5.01, 100.54, 0], ['Parit Buntar', 5.12, 100.49, 0]] },
  { id: 33, code: 'PRK07', state: 'Perak', listed: 'Bukit Larut', towns: [['Bukit Larut', 4.86, 100.79, 943]] },
  { id: 34, code: 'SBH01', state: 'Sabah', listed: 'Bahagian Sandakan (Timur), Tomanggong, Sukau, Bandar Sandakan, Samawang, Kota Kinabatangan, Bukit Garam', towns: [['Sandakan', 5.84, 118.117, 0], ['Sukau', 5.53, 118.29, 0]] },
  { id: 35, code: 'SBH02', state: 'Sabah', listed: 'Bahagian Sandakan (Barat), Terusan, Beluran, Kuamut, Jambongan, Paitan, Telupid, Tongod, Pinangah', towns: [['Beluran', 5.91, 117.09, 0], ['Telupid', 5.63, 117.13, 0]] },
  { id: 36, code: 'SBH03', state: 'Sabah', listed: 'Bahagian Tawau (Timur), Tambisan, Sahabat, Tungku, Semporna, Silabukan, Kunak, Lahad Datu', towns: [['Lahad Datu', 5.03, 118.33, 0], ['Kunak', 4.68, 118.25, 0], ['Semporna', 4.48, 118.61, 0]] },
  { id: 37, code: 'SBH04', state: 'Sabah', listed: 'Bahagian Tawau (Barat), Balung, Bandar Tawau, Pulau Sebatik, Merotai, Kalabakan', towns: [['Tawau', 4.25, 117.89, 0], ['Kalabakan', 4.42, 117.48, 0]] },
  { id: 38, code: 'SBH05', state: 'Sabah', listed: 'Bahagian Kudat, Pulau Banggi, Pitas, Kota Marudu, Matunggong, Kudat', towns: [['Kudat', 6.89, 116.84, 0], ['Kota Marudu', 6.48, 116.76, 0], ['Pitas', 6.67, 117.04, 0]] },
  { id: 39, code: 'SBH06', state: 'Sabah', listed: 'Gunung Kinabalu Ketinggian 4,101 m', towns: [['Gunung Kinabalu', 6.075, 116.558, 4046]] },
  { id: 40, code: 'SBH07', state: 'Sabah', listed: 'Bahagian Pantai Barat, Ranau, Kota Belud, Tuaran, Tamparuli, Kota Kinabalu, Putatan, Penampang, Papar', towns: [['Kota Kinabalu', 5.9804, 116.0735, 0], ['Ranau', 5.95, 116.66, 0], ['Kota Belud', 6.35, 116.43, 0], ['Tuaran', 6.18, 116.23, 0], ['Penampang', 5.93, 116.1, 0], ['Papar', 5.73, 115.93, 0]] },
  { id: 41, code: 'SBH08', state: 'Sabah', listed: 'Bahagian Pendalaman (Atas), Pensiangan, Nabawan, Sook, Sepulut, Tambunan, Keningau', towns: [['Keningau', 5.34, 116.16, 0], ['Tambunan', 5.67, 116.36, 0], ['Nabawan', 5.07, 116.45, 0], ['Pensiangan', 4.6, 116.33, 0]] },
  { id: 42, code: 'SBH09', state: 'Sabah', listed: 'Bahagian Pendalaman (Bawah), Tenom, Long Pa Sia, Membakut, Beaufort, Kuala Penyu, Weston, Menumbok, Sipitang', towns: [['Beaufort', 5.347, 115.745, 0], ['Kuala Penyu', 5.6, 115.59, 0], ['Sipitang', 5.08, 115.55, 0], ['Tenom', 5.13, 115.95, 0], ['Membakut', 5.46, 115.79, 0]] },
  { id: 43, code: 'SGR03', state: 'Selangor', listed: 'Petaling', towns: [['Shah Alam', 3.0733, 101.5185, 0], ['Petaling Jaya', 3.1073, 101.6067, 0], ['Subang Jaya', 3.05, 101.58, 0], ['Puchong', 3.03, 101.62, 0], ['Sungai Buloh', 3.21, 101.58, 0]] },
  { id: 44, code: 'SGR07', state: 'Selangor', listed: 'Kuala Selangor', towns: [['Kuala Selangor', 3.34, 101.25, 0], ['Tanjong Karang', 3.42, 101.18, 0], ['Puncak Alam', 3.23, 101.43, 0]] },
  { id: 45, code: 'SGR08', state: 'Selangor', listed: 'Klang', towns: [['Klang', 3.0449, 101.4455, 0], ['Port Klang', 3.0, 101.39, 0], ['Kapar', 3.14, 101.37, 0]] },
  { id: 46, code: 'SWK03', state: 'Sarawak', listed: 'Lawas, Sundar, Trusan, Limbang, Nanga Mendamit', towns: [['Limbang', 4.75, 115.0, 0], ['Lawas', 4.85, 115.41, 0], ['Sundar', 4.89, 115.21, 0], ['Trusan', 4.78, 115.27, 0], ['Nanga Medamit', 4.49, 114.91, 0]] },
  { id: 47, code: 'SWK05', state: 'Sarawak', listed: 'Miri, Bekenu, Sibuti, Marudi, Mulu, Subis, Beluru, Tinjar, Telang Usan, Long Lama, Long Bedian, Niah, Suai', towns: [['Miri', 4.4, 113.99, 0], ['Marudi', 4.18, 114.32, 0], ['Niah', 3.87, 113.75, 0], ['Bekenu', 4.06, 113.85, 0], ['Mulu', 4.04, 114.81, 0], ['Long Lama', 3.76, 114.41, 0]] },
  { id: 48, code: 'SWK06', state: 'Sarawak', listed: 'Sebauh, Pandan, Bintulu, Tatau', towns: [['Bintulu', 3.17, 113.03, 0], ['Tatau', 2.89, 112.85, 0], ['Sebauh', 3.11, 113.27, 0]] },
  { id: 49, code: 'SWK08', state: 'Sarawak', listed: 'Balingian, Mukah, Oya, Dalat, Igan, Selangau, Kanowit, Sibu', towns: [['Sibu', 2.287, 111.83, 0], ['Mukah', 2.9, 112.09, 0], ['Kanowit', 2.1, 112.15, 0], ['Dalat', 2.74, 111.94, 0], ['Igan', 2.82, 111.71, 0], ['Selangau', 2.52, 112.33, 0], ['Balingian', 2.93, 112.54, 0]] },
  { id: 50, code: 'SWK09', state: 'Sarawak', listed: 'Matu, Daro, Julau, Bintangor, Pakan, Meradong, Sarikei, Tanjung Manis, Belawai, Rajang', towns: [['Sarikei', 2.127, 111.518, 0], ['Bintangor', 2.17, 111.63, 0], ['Daro', 2.52, 111.37, 0], ['Julau', 1.96, 111.8, 0], ['Matu', 2.67, 111.53, 0], ['Pakan', 1.89, 111.68, 0], ['Tanjung Manis', 2.13, 111.34, 0]] },
  { id: 51, code: 'SWK10', state: 'Sarawak', listed: 'Kabong, Roban, Saratok, Nanga Budu, Pusa, Debak, Spaoh, Betong, Lubok Antu, Engkilili, Sri Aman, Lingga, Pantu', towns: [['Sri Aman', 1.237, 111.462, 0], ['Betong', 1.41, 111.52, 0], ['Saratok', 1.73, 111.35, 0], ['Lubok Antu', 1.04, 111.83, 0], ['Kabong', 1.8, 111.12, 0], ['Engkilili', 1.14, 111.67, 0], ['Debak', 1.56, 111.42, 0]] },
  { id: 52, code: 'SWK11', state: 'Sarawak', listed: 'Maludam, Sebuyau, Simunjan, Gedong, Tebedu, Balai Ringin, Serian, Sadong Jaya, Asajaya, Samarahan', towns: [['Serian', 1.17, 110.57, 0], ['Kota Samarahan', 1.46, 110.49, 0], ['Simunjan', 1.39, 110.75, 0], ['Sebuyau', 1.52, 110.94, 0], ['Tebedu', 1.02, 110.35, 0], ['Asajaya', 1.54, 110.61, 0], ['Maludam', 1.66, 111.04, 0]] },
  { id: 53, code: 'SWK12', state: 'Sarawak', listed: 'Siburan, Padawan, Bau, Kuching, Lundu, Sematan', towns: [['Kuching', 1.5533, 110.3592, 0], ['Bau', 1.42, 110.15, 0], ['Lundu', 1.67, 109.86, 0], ['Sematan', 1.81, 109.77, 0], ['Siburan', 1.36, 110.4, 0]] },
  { id: 54, code: 'TRG01', state: 'Terengganu', listed: 'Kuala Terengganu, Marang, Kuala Nerus', towns: [['Kuala Terengganu', 5.33, 103.14, 0], ['Marang', 5.2, 103.21, 0], ['Kuala Nerus', 5.39, 103.09, 0]] },
  { id: 55, code: 'TRG02', state: 'Terengganu', listed: 'Besut, Setiu', towns: [['Jerteh', 5.74, 102.49, 0], ['Setiu', 5.61, 102.73, 0]] },
  { id: 56, code: 'TRG03', state: 'Terengganu', listed: 'Hulu Terengganu', towns: [['Kuala Berang', 5.07, 102.96, 0]] },
  { id: 57, code: 'TRG04', state: 'Terengganu', listed: 'Dungun, Kemaman', towns: [['Dungun', 4.76, 103.42, 0], ['Chukai', 4.23, 103.42, 0]] },
  { id: 58, code: 'WLY01', state: 'Wilayah Persekutuan', listed: 'Kuala Lumpur, Putrajaya', towns: [['Kuala Lumpur', 3.139, 101.6869, 0], ['Putrajaya', 2.9264, 101.6964, 0]] },
  { id: 59, code: 'WLY02', state: 'Wilayah Persekutuan', listed: 'Labuan', towns: [['Labuan', 5.28, 115.24, 0]] },
  { id: 60, before: 43, code: 'SGR01', state: 'Selangor', listed: 'Hulu Selangor', towns: [['Kuala Kubu Bharu', 3.56, 101.65, 0], ['Batang Kali', 3.46, 101.66, 0]] },
  { id: 61, before: 43, code: 'SGR02', state: 'Selangor', listed: 'Gombak', towns: [['Gombak', 3.25, 101.65, 0], ['Rawang', 3.32, 101.58, 0]] },
  { id: 62, before: 43, code: 'SGR04', state: 'Selangor', listed: 'Hulu Langat', towns: [['Kajang', 2.993, 101.79, 0], ['Semenyih', 2.95, 101.85, 0], ['Ampang', 3.15, 101.76, 0]] },
  { id: 63, before: 43, code: 'SGR05', state: 'Selangor', listed: 'Sepang', towns: [['Sepang', 2.69, 101.75, 0], ['Dengkil', 2.87, 101.68, 0], ['Cyberjaya', 2.93, 101.65, 0]] },
  { id: 64, before: 44, code: 'SGR06', state: 'Selangor', listed: 'Sabak Bernam', towns: [['Sabak Bernam', 3.77, 100.99, 0], ['Sungai Besar', 3.68, 100.99, 0], ['Sekinchan', 3.51, 101.1, 0]] },
  { id: 65, before: 45, code: 'SGR09', state: 'Selangor', listed: 'Kuala Langat', towns: [['Banting', 2.81, 101.5, 0], ['Jenjarom', 2.88, 101.5, 0], ['Morib', 2.75, 101.44, 0]] },
  { id: 66, before: 46, code: 'SWK01', state: 'Sarawak', listed: "Bario, Ba'kelalan", towns: [['Bario', 3.75, 115.46, 0], ["Ba'kelalan", 3.98, 115.62, 0]] },
  { id: 67, before: 46, code: 'SWK02', state: 'Sarawak', listed: 'Merapok', towns: [['Merapok', 4.96, 115.51, 0]] },
  { id: 68, before: 48, code: 'SWK04', state: 'Sarawak', listed: 'Sungai Asap, Long Murum, Long Busang, Belaga', towns: [['Belaga', 2.7, 113.78, 0], ['Sungai Asap', 3.05, 113.92, 0]] },
  { id: 69, before: 49, code: 'SWK07', state: 'Sarawak', listed: 'Bukit Mabong, Nanga Merit, Kapit, Song', towns: [['Kapit', 2.016, 112.933, 0], ['Song', 2.01, 112.55, 0]] },
];

/** The app's place list: one row per town, keyed by its zone's id. */
export function jakimPlaces(): { id: number; name: string; nameEn: string; lat: number; lon: number; heightM: number }[] {
  const out: { id: number; name: string; nameEn: string; lat: number; lon: number; heightM: number }[] = [];
  JAKIM_ZONES.forEach(z => {
    for (const [name, lat, lon, heightM] of z.towns) {
      out.push({ id: z.id, name, nameEn: `${name} (${z.code})`, lat, lon, heightM });
    }
  });
  return out;
}

/** What the site's own list of zones (its page's `<option>`s) says otherwise than `JAKIM_ZONES`. */
export function listChanges(html: string): string[] {
  const plain = (t: string) => t.replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const site = new Map<string, string>();
  for (const m of html.matchAll(/<option[^>]*value=["']([A-Z]{3}\d{2})["'][^>]*>([^<]*)/g)) site.set(m[1], plain(m[2]).replace(/^[A-Z]{3}\d{2} - /, ''));
  if (!site.size) return ['the page lists no zones'];
  const out: string[] = [];
  for (const z of JAKIM_ZONES) {
    const now = site.get(z.code);
    if (now !== z.listed) out.push(`${z.code}: ${now === undefined ? 'gone' : `now "${now}"`}, was "${z.listed}"`);
    site.delete(z.code);
  }
  for (const [code, name] of site) out.push(`${code}: new, "${name}"`);
  return out;
}
