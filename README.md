# Vietnam Rooftop Solar PV — Interactive Map

Bản đồ WebGIS tương tác giám sát điện mặt trời áp mái (Rooftop Solar - RTS) tại Việt Nam, sử dụng dữ liệu EVN giai đoạn 12/2019 - 12/2020.

🌐 **Live map:** [Click here](https://jamberry129-lab.github.io/Vietnam-Rooftop-Solar-Map)

## Tính năng

- **Bản đồ choropleth** 63 tỉnh thành với 6 lớp dữ liệu:
  - Công suất lắp đặt (MWp)
  - Số hệ thống RTS
  - Sản lượng phát lưới (MWh)
  - Bức xạ mặt trời GHI (kWh/m²/năm)
  - Dân số & hộ dân cư
  - Tiềm năng lý thuyết (GWh/năm)
- **Popup APVI-style** khi click vào tỉnh: dân số, GHI, PVOUT, breakdown theo loại hình (Công nghiệp / Thương mại / Hành chính / Dân dụng)
- **Dropdown tháng** (12/2019 → 12/2020)
- **Panel truy vấn**: tìm kiếm tỉnh, lọc & xếp hạng, so sánh 2 tỉnh

## Nguồn dữ liệu

| Dữ liệu | Nguồn |
|---------|-------|
| RTS Monitoring | EVN (Tập đoàn Điện lực Việt Nam) |
| Bức xạ mặt trời | Global Solar Atlas v2 (World Bank) |
| Dân số / Hộ dân cư | Tổng cục Thống kê Việt Nam (2020) |
| Ranh giới tỉnh | Vietnam Provinces GeoJSON |

## Công nghệ

- [Leaflet.js 1.9](https://leafletjs.com/) — bản đồ tương tác
- [Chart.js 4.4](https://www.chartjs.org/) — biểu đồ
- Static hosting trên [GitHub Pages](https://pages.github.com)

## License

MIT
