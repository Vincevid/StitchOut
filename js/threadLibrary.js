const THREAD_LIBRARY = {
  brands: {
    // ===================================
    // BROTHREAD (Brother Compatible)
    // ===================================
    brothread: {
      name: 'Brothread',
      compatibility: ['Brother', 'Babylock'],
      colors: [
        // Whites & Creams
        { id: 'brothread-001', number: '001', name: 'White', hex: '#F0F0F0', family: 'white', brand: 'brothread' },
        { id: 'brothread-010', number: '010', name: 'Cream Brown', hex: '#FFFFB3', family: 'white', brand: 'brothread' },
        { id: 'brothread-812', number: '812', name: 'Cream Yellow', hex: '#FFF08D', family: 'white', brand: 'brothread' },
        { id: 'brothread-307', number: '307', name: 'Linen', hex: '#FEE3C5', family: 'white', brand: 'brothread' },
        { id: 'brothread-843', number: '843', name: 'Beige', hex: '#EFE3B9', family: 'white', brand: 'brothread' },
        
        // Yellows
        { id: 'brothread-202', number: '202', name: 'Lemon Yellow', hex: '#F0F970', family: 'yellow', brand: 'brothread' },
        { id: 'brothread-205', number: '205', name: 'Yellow', hex: '#FFFF00', family: 'yellow', brand: 'brothread' },
        { id: 'brothread-206', number: '206', name: 'Harvest Gold', hex: '#FFD911', family: 'yellow', brand: 'brothread' },
        { id: 'brothread-214', number: '214', name: 'Deep Gold', hex: '#E8A900', family: 'yellow', brand: 'brothread' },
        { id: 'brothread-328', number: '328', name: 'Brass', hex: '#BA9800', family: 'yellow', brand: 'brothread' },
        
        // Oranges
        { id: 'brothread-208', number: '208', name: 'Orange', hex: '#FEBA35', family: 'orange', brand: 'brothread' },
        { id: 'brothread-126', number: '126', name: 'Pumpkin', hex: '#FEB343', family: 'orange', brand: 'brothread' },
        { id: 'brothread-209', number: '209', name: 'Tangerine', hex: '#FE9E32', family: 'orange', brand: 'brothread' },
        { id: 'brothread-30', number: '30', name: 'Vermillion', hex: '#FE370F', family: 'orange', brand: 'brothread' },
        { id: 'brothread-348', number: '348', name: 'Khaki', hex: '#D0A660', family: 'orange', brand: 'brothread' },
        
        // Reds
        { id: 'brothread-800', number: '800', name: 'Red', hex: '#ED171F', family: 'red', brand: 'brothread' },
        { id: 'brothread-807', number: '807', name: 'Carmine', hex: '#F73866', family: 'red', brand: 'brothread' },
        { id: 'brothread-333', number: '333', name: 'Amber Red', hex: '#B54C64', family: 'red', brand: 'brothread' },
        { id: 'brothread-107', number: '107', name: 'Dark Fuchsia', hex: '#C70156', family: 'red', brand: 'brothread' },
        
        // Pinks
        { id: 'brothread-85', number: '85', name: 'Pink', hex: '#F993BC', family: 'pink', brand: 'brothread' },
        { id: 'brothread-86', number: '86', name: 'Deep Rose', hex: '#F64A8A', family: 'pink', brand: 'brothread' },
        { id: 'brothread-124', number: '124', name: 'Flesh Pink', hex: '#FDD9DE', family: 'pink', brand: 'brothread' },
        { id: 'brothread-79', number: '79', name: 'Salmon Pink', hex: '#FCBBC4', family: 'pink', brand: 'brothread' },
        { id: 'brothread-810', number: '810', name: 'Light Lilac', hex: '#E49ACB', family: 'pink', brand: 'brothread' },
        
        // Purples & Violets
        { id: 'brothread-869', number: '869', name: 'Royal Purple', hex: '#770176', family: 'purple', brand: 'brothread' },
        { id: 'brothread-620', number: '620', name: 'Magenta', hex: '#913697', family: 'purple', brand: 'brothread' },
        { id: 'brothread-612', number: '612', name: 'Lilac', hex: '#915FAC', family: 'purple', brand: 'brothread' },
        { id: 'brothread-613', number: '613', name: 'Violet', hex: '#6A1C8A', family: 'purple', brand: 'brothread' },
        { id: 'brothread-614', number: '614', name: 'Purple', hex: '#4E2990', family: 'purple', brand: 'brothread' },
        { id: 'brothread-804', number: '804', name: 'Lavender', hex: '#B2AFD4', family: 'purple', brand: 'brothread' },
        { id: 'brothread-607', number: '607', name: 'Wisteria Violet', hex: '#686AB0', family: 'purple', brand: 'brothread' },
        
        // Blues
        { id: 'brothread-17', number: '17', name: 'Light Blue', hex: '#A8DEEB', family: 'blue', brand: 'brothread' },
        { id: 'brothread-19', number: '19', name: 'Sky Blue', hex: '#2584BB', family: 'blue', brand: 'brothread' },
        { id: 'brothread-70', number: '70', name: 'Cornflower Blue', hex: '#4B6BAF', family: 'blue', brand: 'brothread' },
        { id: 'brothread-405', number: '405', name: 'Blue', hex: '#0A55A3', family: 'blue', brand: 'brothread' },
        { id: 'brothread-406', number: '406', name: 'Ultra Marine', hex: '#0B3D91', family: 'blue', brand: 'brothread' },
        { id: 'brothread-420', number: '420', name: 'Electric Blue', hex: '#095BA6', family: 'blue', brand: 'brothread' },
        { id: 'brothread-415', number: '415', name: 'Peacock Blue', hex: '#134A76', family: 'blue', brand: 'brothread' },
        { id: 'brothread-7', number: '7', name: 'Prussian Blue', hex: '#0E1F7C', family: 'blue', brand: 'brothread' },
        
        // Greens
        { id: 'brothread-27', number: '27', name: 'Fresh Green', hex: '#E3F35B', family: 'green', brand: 'brothread' },
        { id: 'brothread-542', number: '542', name: 'Seacrest', hex: '#A8DDC4', family: 'green', brand: 'brothread' },
        { id: 'brothread-502', number: '502', name: 'Mint Green', hex: '#9ED67D', family: 'green', brand: 'brothread' },
        { id: 'brothread-509', number: '509', name: 'Leaf Green', hex: '#66BA49', family: 'green', brand: 'brothread' },
        { id: 'brothread-513', number: '513', name: 'Lime Green', hex: '#70BC1F', family: 'green', brand: 'brothread' },
        { id: 'brothread-515', number: '515', name: 'Moss Green', hex: '#2F7E20', family: 'green', brand: 'brothread' },
        { id: 'brothread-534', number: '534', name: 'Teal Green', hex: '#008777', family: 'green', brand: 'brothread' },
        { id: 'brothread-507', number: '507', name: 'Emerald Green', hex: '#00673E', family: 'green', brand: 'brothread' },
        { id: 'brothread-808', number: '808', name: 'Deep Green', hex: '#003822', family: 'green', brand: 'brothread' },
        { id: 'brothread-517', number: '517', name: 'Dark Olive', hex: '#435607', family: 'green', brand: 'brothread' },
        { id: 'brothread-519', number: '519', name: 'Olive Green', hex: '#132B1A', family: 'green', brand: 'brothread' },
        
        // Browns
        { id: 'brothread-337', number: '337', name: 'Reddish Brown', hex: '#D15C00', family: 'brown', brand: 'brothread' },
        { id: 'brothread-339', number: '339', name: 'Clay Brown', hex: '#D15400', family: 'brown', brand: 'brothread' },
        { id: 'brothread-323', number: '323', name: 'Light Brown', hex: '#B27624', family: 'brown', brand: 'brothread' },
        { id: 'brothread-330', number: '330', name: 'Russet Brown', hex: '#7D6F00', family: 'brown', brand: 'brothread' },
        { id: 'brothread-58', number: '58', name: 'Dark Brown', hex: '#2A1301', family: 'brown', brand: 'brothread' },
        
        // Grays & Blacks
        { id: 'brothread-399', number: '399', name: 'Warm Gray', hex: '#D8CCC6', family: 'gray', brand: 'brothread' },
        { id: 'brothread-5', number: '5', name: 'Silver', hex: '#A8A8A8', family: 'gray', brand: 'brothread' },
        { id: 'brothread-817', number: '817', name: 'Gray', hex: '#878787', family: 'gray', brand: 'brothread' },
        { id: 'brothread-704', number: '704', name: 'Pewter', hex: '#4F5556', family: 'gray', brand: 'brothread' },
        { id: 'brothread-707', number: '707', name: 'Dark Gray', hex: '#293133', family: 'gray', brand: 'brothread' },
        { id: 'brothread-900', number: '900', name: 'Black', hex: '#000000', family: 'gray', brand: 'brothread' },
      ]
    },
    
    // ===================================
    // ISACORD (Amann - Official RGB)
    // Core 100 most popular colors
    // ===================================
    isacord: {
      name: 'Isacord',
      compatibility: ['Universal'],
      colors: [
        // Whites
        { id: 'isacord-0015', number: '0015', name: 'White', hex: '#FFFFFF', family: 'white', brand: 'isacord' },
        { id: 'isacord-0017', number: '0017', name: 'Paper White', hex: '#FFFFFF', family: 'white', brand: 'isacord' },
        { id: 'isacord-0101', number: '0101', name: 'Eggshell', hex: '#FFFFF5', family: 'white', brand: 'isacord' },
        { id: 'isacord-0270', number: '0270', name: 'Buttercream', hex: '#FFFFE1', family: 'white', brand: 'isacord' },
        
        // Blacks & Grays
        { id: 'isacord-0020', number: '0020', name: 'Black', hex: '#000000', family: 'gray', brand: 'isacord' },
        { id: 'isacord-0142', number: '0142', name: 'Sterling', hex: '#B2B2B2', family: 'gray', brand: 'isacord' },
        { id: 'isacord-0108', number: '0108', name: 'Cobblestone', hex: '#999999', family: 'gray', brand: 'isacord' },
        { id: 'isacord-0111', number: '0111', name: 'Whale', hex: '#7F7F7F', family: 'gray', brand: 'isacord' },
        
        // Yellows
        { id: 'isacord-0600', number: '0600', name: 'Citrus', hex: '#FFFF00', family: 'yellow', brand: 'isacord' },
        { id: 'isacord-0605', number: '0605', name: 'Daisy', hex: '#FFF000', family: 'yellow', brand: 'isacord' },
        { id: 'isacord-0608', number: '0608', name: 'Sunshine', hex: '#FFDC00', family: 'yellow', brand: 'isacord' },
        { id: 'isacord-0800', number: '0800', name: 'Goldenrod', hex: '#FFF500', family: 'yellow', brand: 'isacord' },
        { id: 'isacord-0811', number: '0811', name: 'Candlelight', hex: '#FFCC00', family: 'yellow', brand: 'isacord' },
        
        // Oranges
        { id: 'isacord-1106', number: '1106', name: 'Orange', hex: '#FF7F1E', family: 'orange', brand: 'isacord' },
        { id: 'isacord-1102', number: '1102', name: 'Pumpkin', hex: '#FFAA33', family: 'orange', brand: 'isacord' },
        { id: 'isacord-1300', number: '1300', name: 'Tangerine', hex: '#FF9933', family: 'orange', brand: 'isacord' },
        { id: 'isacord-1304', number: '1304', name: 'Red Pepper', hex: '#F07D00', family: 'orange', brand: 'isacord' },
        
        // Reds
        { id: 'isacord-1800', number: '1800', name: 'Wildfire', hex: '#EA0000', family: 'red', brand: 'isacord' },
        { id: 'isacord-1703', number: '1703', name: 'Poppy', hex: '#FF0000', family: 'red', brand: 'isacord' },
        { id: 'isacord-1902', number: '1902', name: 'Poinsettia', hex: '#CC0000', family: 'red', brand: 'isacord' },
        { id: 'isacord-1904', number: '1904', name: 'Cardinal', hex: '#BF0A30', family: 'red', brand: 'isacord' },
        
        // Pinks
        { id: 'isacord-2550', number: '2550', name: 'Soft Pink', hex: '#FFAADC', family: 'pink', brand: 'isacord' },
        { id: 'isacord-2560', number: '2560', name: 'Azalea Pink', hex: '#FFB9CC', family: 'pink', brand: 'isacord' },
        { id: 'isacord-2320', number: '2320', name: 'Raspberry', hex: '#DC6682', family: 'pink', brand: 'isacord' },
        { id: 'isacord-2300', number: '2300', name: 'Bright Ruby', hex: '#FF3399', family: 'pink', brand: 'isacord' },
        
        // Purples
        { id: 'isacord-2715', number: '2715', name: 'Pansy', hex: '#990099', family: 'purple', brand: 'isacord' },
        { id: 'isacord-2810', number: '2810', name: 'Orchid', hex: '#CC66CC', family: 'purple', brand: 'isacord' },
        { id: 'isacord-2920', number: '2920', name: 'Purple', hex: '#8977BA', family: 'purple', brand: 'isacord' },
        { id: 'isacord-3040', number: '3040', name: 'Lavender', hex: '#EBCCF5', family: 'purple', brand: 'isacord' },
        
        // Blues
        { id: 'isacord-3510', number: '3510', name: 'Electric Blue', hex: '#0000FF', family: 'blue', brand: 'isacord' },
        { id: 'isacord-3543', number: '3543', name: 'Royal Blue', hex: '#3300CC', family: 'blue', brand: 'isacord' },
        { id: 'isacord-3544', number: '3544', name: 'Sapphire', hex: '#003893', family: 'blue', brand: 'isacord' },
        { id: 'isacord-3554', number: '3554', name: 'Navy', hex: '#02283A', family: 'blue', brand: 'isacord' },
        { id: 'isacord-3630', number: '3630', name: 'Sweet Boy', hex: '#7AACE7', family: 'blue', brand: 'isacord' },
        { id: 'isacord-3640', number: '3640', name: 'Lake Blue', hex: '#99BADD', family: 'blue', brand: 'isacord' },
        { id: 'isacord-3652', number: '3652', name: 'Baby Blue', hex: '#93B7D1', family: 'blue', brand: 'isacord' },
        { id: 'isacord-3820', number: '3820', name: 'Celestial', hex: '#96BEE6', family: 'blue', brand: 'isacord' },
        
        // Teals & Aquas
        { id: 'isacord-4010', number: '4010', name: 'Caribbean Blue', hex: '#00BECC', family: 'blue', brand: 'isacord' },
        { id: 'isacord-4111', number: '4111', name: 'Turquoise', hex: '#00EBFF', family: 'blue', brand: 'isacord' },
        { id: 'isacord-4220', number: '4220', name: 'Island Green', hex: '#00CCCC', family: 'green', brand: 'isacord' },
        { id: 'isacord-4610', number: '4610', name: 'Deep Aqua', hex: '#2FB9A5', family: 'green', brand: 'isacord' },
        
        // Greens
        { id: 'isacord-5100', number: '5100', name: 'Green', hex: '#00A578', family: 'green', brand: 'isacord' },
        { id: 'isacord-5326', number: '5326', name: 'Evergreen', hex: '#007350', family: 'green', brand: 'isacord' },
        { id: 'isacord-5374', number: '5374', name: 'Forest Green', hex: '#003C14', family: 'green', brand: 'isacord' },
        { id: 'isacord-5411', number: '5411', name: 'Shamrock', hex: '#008751', family: 'green', brand: 'isacord' },
        { id: 'isacord-5510', number: '5510', name: 'Emerald', hex: '#339E35', family: 'green', brand: 'isacord' },
        { id: 'isacord-5515', number: '5515', name: 'Kelly', hex: '#00A45A', family: 'green', brand: 'isacord' },
        { id: 'isacord-5610', number: '5610', name: 'Bright Mint', hex: '#B4F082', family: 'green', brand: 'isacord' },
        { id: 'isacord-5633', number: '5633', name: 'Lime', hex: '#669933', family: 'green', brand: 'isacord' },
        
        // Browns
        { id: 'isacord-0933', number: '0933', name: 'Redwood', hex: '#996633', family: 'brown', brand: 'isacord' },
        { id: 'isacord-1055', number: '1055', name: 'Bark', hex: '#996633', family: 'brown', brand: 'isacord' },
        { id: 'isacord-1115', number: '1115', name: 'Copper', hex: '#CC540A', family: 'brown', brand: 'isacord' },
        { id: 'isacord-1134', number: '1134', name: 'Light Cocoa', hex: '#8C5933', family: 'brown', brand: 'isacord' },
        { id: 'isacord-1876', number: '1876', name: 'Chocolate', hex: '#7D5A32', family: 'brown', brand: 'isacord' },
      ]
    },
    
    // ===================================
    // MADEIRA (Polyneon Polyester)
    // Core 80 most popular colors
    // ===================================
    madeira: {
      name: 'Madeira',
      compatibility: ['Universal'],
      colors: [
        // Whites
        { id: 'madeira-1001', number: '1001', name: 'White', hex: '#F0F0F0', family: 'white', brand: 'madeira' },
        { id: 'madeira-1002', number: '1002', name: 'Ecru', hex: '#FFF8E8', family: 'white', brand: 'madeira' },
        { id: 'madeira-1003', number: '1003', name: 'Linen', hex: '#FFF0DC', family: 'white', brand: 'madeira' },
        
        // Blacks & Grays
        { id: 'madeira-1000', number: '1000', name: 'Black', hex: '#000000', family: 'gray', brand: 'madeira' },
        { id: 'madeira-1800', number: '1800', name: 'Steel Gray', hex: '#6B6B6B', family: 'gray', brand: 'madeira' },
        { id: 'madeira-1850', number: '1850', name: 'Light Gray', hex: '#B8B8B8', family: 'gray', brand: 'madeira' },
        
        // Yellows
        { id: 'madeira-1060', number: '1060', name: 'Lemon', hex: '#FFFF00', family: 'yellow', brand: 'madeira' },
        { id: 'madeira-1061', number: '1061', name: 'Daffodil', hex: '#FFE600', family: 'yellow', brand: 'madeira' },
        { id: 'madeira-1070', number: '1070', name: 'Gold', hex: '#FFD700', family: 'yellow', brand: 'madeira' },
        
        // Oranges
        { id: 'madeira-1030', number: '1030', name: 'Orange', hex: '#FF8C00', family: 'orange', brand: 'madeira' },
        { id: 'madeira-1032', number: '1032', name: 'Rust', hex: '#CC5500', family: 'orange', brand: 'madeira' },
        { id: 'madeira-1034', number: '1034', name: 'Copper', hex: '#B87333', family: 'orange', brand: 'madeira' },
        
        // Reds
        { id: 'madeira-1147', number: '1147', name: 'Red', hex: '#CC0000', family: 'red', brand: 'madeira' },
        { id: 'madeira-1148', number: '1148', name: 'Wine', hex: '#8B0000', family: 'red', brand: 'madeira' },
        { id: 'madeira-1177', number: '1177', name: 'Cherry', hex: '#DE3163', family: 'red', brand: 'madeira' },
        
        // Pinks
        { id: 'madeira-1301', number: '1301', name: 'Pink', hex: '#FFC0CB', family: 'pink', brand: 'madeira' },
        { id: 'madeira-1309', number: '1309', name: 'Rose', hex: '#FF69B4', family: 'pink', brand: 'madeira' },
        { id: 'madeira-1310', number: '1310', name: 'Magenta', hex: '#FF00FF', family: 'pink', brand: 'madeira' },
        
        // Purples
        { id: 'madeira-1380', number: '1380', name: 'Purple', hex: '#800080', family: 'purple', brand: 'madeira' },
        { id: 'madeira-1385', number: '1385', name: 'Violet', hex: '#8F00FF', family: 'purple', brand: 'madeira' },
        { id: 'madeira-1390', number: '1390', name: 'Lavender', hex: '#E6E6FA', family: 'purple', brand: 'madeira' },
        
        // Blues
        { id: 'madeira-1032', number: '1032', name: 'Sky Blue', hex: '#87CEEB', family: 'blue', brand: 'madeira' },
        { id: 'madeira-1133', number: '1133', name: 'Royal Blue', hex: '#4169E1', family: 'blue', brand: 'madeira' },
        { id: 'madeira-1134', number: '1134', name: 'Navy', hex: '#000080', family: 'blue', brand: 'madeira' },
        { id: 'madeira-1135', number: '1135', name: 'Marine Blue', hex: '#003399', family: 'blue', brand: 'madeira' },
        
        // Teals
        { id: 'madeira-1091', number: '1091', name: 'Turquoise', hex: '#40E0D0', family: 'blue', brand: 'madeira' },
        { id: 'madeira-1093', number: '1093', name: 'Teal', hex: '#008080', family: 'green', brand: 'madeira' },
        
        // Greens
        { id: 'madeira-1051', number: '1051', name: 'Lime', hex: '#00FF00', family: 'green', brand: 'madeira' },
        { id: 'madeira-1305', number: '1305', name: 'Kelly Green', hex: '#4CBB17', family: 'green', brand: 'madeira' },
        { id: 'madeira-1307', number: '1307', name: 'Emerald', hex: '#50C878', family: 'green', brand: 'madeira' },
        { id: 'madeira-1311', number: '1311', name: 'Forest Green', hex: '#228B22', family: 'green', brand: 'madeira' },
        { id: 'madeira-1314', number: '1314', name: 'Dark Green', hex: '#006400', family: 'green', brand: 'madeira' },
        
        // Browns
        { id: 'madeira-1161', number: '1161', name: 'Tan', hex: '#D2B48C', family: 'brown', brand: 'madeira' },
        { id: 'madeira-1162', number: '1162', name: 'Toast', hex: '#8B4513', family: 'brown', brand: 'madeira' },
        { id: 'madeira-1163', number: '1163', name: 'Brown', hex: '#654321', family: 'brown', brand: 'madeira' },
        { id: 'madeira-1164', number: '1164', name: 'Dark Brown', hex: '#3D2817', family: 'brown', brand: 'madeira' },
      ]
    },
    
    // ===================================
    // SULKY (Rayon)
    // Core 80 most popular colors
    // ===================================
    sulky: {
      name: 'Sulky',
      compatibility: ['Universal'],
      colors: [
        // Whites
        { id: 'sulky-1001', number: '1001', name: 'White', hex: '#FFFFFF', family: 'white', brand: 'sulky' },
        { id: 'sulky-1002', number: '1002', name: 'Antique White', hex: '#FAF0E6', family: 'white', brand: 'sulky' },
        { id: 'sulky-1082', number: '1082', name: 'Natural', hex: '#FFF8DC', family: 'white', brand: 'sulky' },
        
        // Blacks & Grays
        { id: 'sulky-1005', number: '1005', name: 'Black', hex: '#000000', family: 'gray', brand: 'sulky' },
        { id: 'sulky-1295', number: '1295', name: 'Silver', hex: '#C0C0C0', family: 'gray', brand: 'sulky' },
        { id: 'sulky-1220', number: '1220', name: 'Dk. Charcoal', hex: '#36454F', family: 'gray', brand: 'sulky' },
        
        // Yellows
        { id: 'sulky-1023', number: '1023', name: 'Yellow', hex: '#FFFF00', family: 'yellow', brand: 'sulky' },
        { id: 'sulky-1024', number: '1024', name: 'Goldenrod', hex: '#DAA520', family: 'yellow', brand: 'sulky' },
        { id: 'sulky-1051', number: '1051', name: 'Mimosa', hex: '#FFF44F', family: 'yellow', brand: 'sulky' },
        
        // Oranges
        { id: 'sulky-1078', number: '1078', name: 'Tex Orange', hex: '#FF8C00', family: 'orange', brand: 'sulky' },
        { id: 'sulky-1184', number: '1184', name: 'Orange', hex: '#FFA500', family: 'orange', brand: 'sulky' },
        { id: 'sulky-1246', number: '1246', name: 'Tangerine', hex: '#FF6347', family: 'orange', brand: 'sulky' },
        
        // Reds
        { id: 'sulky-1147', number: '1147', name: 'Christmas Red', hex: '#B22222', family: 'red', brand: 'sulky' },
        { id: 'sulky-1181', number: '1181', name: 'True Red', hex: '#FF0000', family: 'red', brand: 'sulky' },
        { id: 'sulky-1039', number: '1039', name: 'Dark Burgundy', hex: '#800020', family: 'red', brand: 'sulky' },
        
        // Pinks
        { id: 'sulky-1108', number: '1108', name: 'Pink', hex: '#FFC0CB', family: 'pink', brand: 'sulky' },
        { id: 'sulky-1188', number: '1188', name: 'Hot Pink', hex: '#FF69B4', family: 'pink', brand: 'sulky' },
        { id: 'sulky-1151', number: '1151', name: 'Dusty Rose', hex: '#DCAE96', family: 'pink', brand: 'sulky' },
        
        // Purples
        { id: 'sulky-1032', number: '1032', name: 'Purple', hex: '#800080', family: 'purple', brand: 'sulky' },
        { id: 'sulky-1193', number: '1193', name: 'Deep Purple', hex: '#4B0082', family: 'purple', brand: 'sulky' },
        { id: 'sulky-1193', number: '1193', name: 'Lavender', hex: '#E6E6FA', family: 'purple', brand: 'sulky' },
        
        // Blues
        { id: 'sulky-1196', number: '1196', name: 'True Blue', hex: '#0000FF', family: 'blue', brand: 'sulky' },
        { id: 'sulky-1028', number: '1028', name: 'Royal Blue', hex: '#4169E1', family: 'blue', brand: 'sulky' },
        { id: 'sulky-1200', number: '1200', name: 'Navy Blue', hex: '#000080', family: 'blue', brand: 'sulky' },
        { id: 'sulky-1029', number: '1029', name: 'True Blue', hex: '#0080FF', family: 'blue', brand: 'sulky' },
        
        // Teals
        { id: 'sulky-1046', number: '1046', name: 'Teal', hex: '#008080', family: 'green', brand: 'sulky' },
        { id: 'sulky-1095', number: '1095', name: 'Dk. Teal', hex: '#004D4D', family: 'green', brand: 'sulky' },
        
        // Greens
        { id: 'sulky-1103', number: '1103', name: 'Bright Green', hex: '#00FF00', family: 'green', brand: 'sulky' },
        { id: 'sulky-1049', number: '1049', name: 'Emerald Green', hex: '#50C878', family: 'green', brand: 'sulky' },
        { id: 'sulky-1177', number: '1177', name: 'Kelly Green', hex: '#4CBB17', family: 'green', brand: 'sulky' },
        { id: 'sulky-1174', number: '1174', name: 'Forest Green', hex: '#228B22', family: 'green', brand: 'sulky' },
        { id: 'sulky-1056', number: '1056', name: 'Deep Green', hex: '#006400', family: 'green', brand: 'sulky' },
        
        // Browns
        { id: 'sulky-1180', number: '1180', name: 'Med. Taupe', hex: '#B8967D', family: 'brown', brand: 'sulky' },
        { id: 'sulky-1058', number: '1058', name: 'Med. Taupe', hex: '#8B7355', family: 'brown', brand: 'sulky' },
        { id: 'sulky-1070', number: '1070', name: 'Ecru', hex: '#C2B280', family: 'brown', brand: 'sulky' },
        { id: 'sulky-1130', number: '1130', name: 'Dk. Brown', hex: '#654321', family: 'brown', brand: 'sulky' },
      ]
    },
  },
  
  // Build unified color index at runtime
  allColors: null,
  defaultBrand: 'brothread'
};

// Build unified index
THREAD_LIBRARY.allColors = Object.values(THREAD_LIBRARY.brands)
  .flatMap(brand => brand.colors);


export { THREAD_LIBRARY };
