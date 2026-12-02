# Tiêu chí đánh giá AF Booking khi triển khai cho đội vận hành

AF Booking tập trung việc tra cứu, cập nhật và bàn giao booking vào một nơi. Khi mở một booking, người xử lý cần biết ngay tình trạng hiện tại, ai cập nhật gần nhất, việc gì còn mở và có thể xem lại lịch sử khi cần đối soát.

| Tiêu chí cốt lõi | Cách kiểm chứng khi review |
| --- | --- |
| **Tra cứu nhanh và đúng booking** | Cho agent tìm cùng một booking bằng mã CW, trạm và tháng. Đo thời gian từ khi nhận yêu cầu đến khi xác định được trạng thái hiện tại. |
| **Bàn giao rõ người và rõ việc** | Tạo một ghi chú có giao việc, mở bằng tài khoản người nhận rồi cập nhật kết quả. Theo dõi số booking chậm cập nhật và thời gian từ lúc tạo ticket đến khi QC xử lý. |
| **Dữ liệu có thể truy vết** | Đối chiếu trạng thái hiện tại với lịch sử, người sửa và thời điểm. Thử hai agent cùng cập nhật một booking để xem cách hệ thống phát hiện xung đột và giữ bản nháp. |
| **Báo cáo đáng tin cậy** | Chọn một khoảng ngày và bộ lọc cố định, đối chiếu số booking duy nhất, số lượt cập nhật và trạng thái cuối với dữ liệu mẫu, sau đó so với Excel cùng bộ lọc. Xác nhận múi giờ nghiệp vụ khi chốt số theo ngày. |
| **Phân quyền đúng vai trò** | Dùng ba tài khoản Agent, QC và Admin để kiểm tra quyền xem báo cáo nhóm, xử lý ticket và quản lý tài khoản. Kiểm tra lịch sử xử lý khi có thay đổi cần truy vết. |
| **Vận hành và khôi phục được** | Xác định người phụ trách khi có sự cố. Kiểm tra trạng thái dịch vụ, bản sao lưu mã hóa gần nhất và kết quả thử khôi phục trên môi trường riêng. Ghi nhận tỷ lệ lỗi và độ trễ khi nhiều người dùng cùng lúc. |

## Kịch bản demo với quản lý

1. Mở **Tổng hợp → Chậm cập nhật**, tìm một booking và xem lịch sử để xác định việc còn lại.
2. Thêm ghi chú, giao việc hoặc gửi ticket cho QC. Đổi tài khoản để xem người nhận thấy gì và kết quả được ghi lại ở đâu.
3. Mở **Báo cáo**, chọn **7 ngày gần nhất**, xem theo trạm và xuất Excel để đối chiếu cùng khoảng ngày.

Khi đánh giá thử nghiệm, lấy số liệu của cùng nhóm và cùng loại việc trước và sau khi dùng ứng dụng. Ưu tiên ba chỉ số để trình bày là thời gian tra cứu booking, số booking chậm cập nhật và thời gian xử lý ticket QC. Thống nhất mức cải thiện mục tiêu với người phụ trách vận hành trước khi mở rộng.
