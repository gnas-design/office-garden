// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Thầy xem: nội dung chiêm tinh phương Tây (hoàng đạo nhiệt đới), giọng Thầy Tâm An gọi người xem là "con".
// Chỉ dữ liệu, ES module. Thứ tự cung 0..11 = Bạch Dương, Kim Ngưu, Song Tử, Cự Giải, Sư Tử, Xử Nữ,
// Thiên Bình, Bọ Cạp, Nhân Mã, Ma Kết, Bảo Bình, Song Ngư.
// Lời văn viết lại bằng lời riêng, tổng hợp ý chung từ nhiều nguồn (xem NGUON). Chép từ.

export const CUNG = ['Bạch Dương', 'Kim Ngưu', 'Song Tử', 'Cự Giải', 'Sư Tử', 'Xử Nữ', 'Thiên Bình', 'Bọ Cạp', 'Nhân Mã', 'Ma Kết', 'Bảo Bình', 'Song Ngư'];

export const MAT_TROI = [
  { // Bạch Dương
    tongQuan: "Con mang dòng khí của người mở đường: thấy việc là muốn lao vào, thấy chỗ trống là muốn là người đặt dấu chân đầu tiên. Bạch Dương nằm ở đầu vòng hoàng đạo, ngay lúc xuân bắt đầu, nên cái chất khởi đầu, trẻ trung, thẳng thắn thấm vào con từ gốc. Con sống bằng nhiệt huyết, ghét chờ đợi lòng vòng, và thường nhận ra mình muốn gì ngay trong một nhịp thở. Phần đẹp nhất của con là sự can đảm dám thử khi người khác còn đang tính.",
    diemManh: ["Dám bắt đầu, ít khi để ý tưởng nằm yên trên giấy", "Thẳng thắn, nói điều mình nghĩ nên người đối diện đỡ phải đoán", "Năng lượng dồi dào, truyền lửa cho cả nhóm", "Hồi phục nhanh sau vấp ngã, ít thù dai", "Trung thực và có tinh thần bảo vệ người yếu thế hơn mình"],
    canLuuY: ["Dễ nóng vội, làm trước rồi mới nghĩ, đôi khi bỏ sót chi tiết", "Mau chán khi việc kéo dài, cần học cách đi nốt đoạn cuối", "Lời nói thẳng đôi lúc làm người khác chạnh lòng dù con không cố ý", "Muốn là người dẫn đầu nên đôi khi quên lắng nghe"],
    congViec: "Con làm tốt ở những chỗ cần tốc độ, quyết đoán và người dám nhận việc khó. Con hợp vai khai phá hơn là việc lặp đi lặp lại cả ngày. Có đồng đội bù cho phần chi tiết thì con tỏa sáng rất nhanh.",
    ngheGoiY: ["Khởi nghiệp, kinh doanh tự chủ", "Huấn luyện viên, vận động viên", "Quản lý dự án giai đoạn mở đầu", "Sales, phát triển thị trường", "Cứu hộ, y tế cấp cứu", "Thiết kế sản phẩm mới"],
    tinhYeu: "Con yêu thẳng, chủ động và nhiệt tình, thích cảm giác săn đuổi và những bất ngờ nho nhỏ. Con quý người dám nói thật và đủ vững để theo kịp nhịp của con. Khi đã thương, con bảo vệ người ấy rất ra mặt.",
    banBe: "Con là người rủ cả hội đi làm gì đó vui, bạn bè thấy con như cục pin của nhóm. Cãi nhau nhanh mà làm lành cũng nhanh.",
    loiKhuyen: "Trước khi bấm gửi hay bước đi, con hít một hơi dài, đếm tới ba. Chừng đó là đủ để lửa của con thành ánh sáng thay vì tàn lửa."
  },
  { // Kim Ngưu
    tongQuan: "Con là người của mặt đất vững chãi: thích những điều cụ thể, chạm được, nếm được, tin được. Kim Ngưu do Kim Tinh cai quản nên con có khiếu thưởng thức đồ ăn ngon, âm thanh êm, chất liệu mềm, không gian dễ chịu. Con chậm mà chắc, đã chọn thì gắn bó lâu. Người ta thường thấy ở con cảm giác an toàn, như một góc nhà ấm ngày mưa.",
    diemManh: ["Kiên nhẫn và bền bỉ, việc gì làm đều tới nơi tới chốn", "Đáng tin, nói được làm được", "Có gu thẩm mỹ và khiếu thưởng thức đời sống", "Thực tế, giỏi giữ gìn và vun vén của cải", "Trung thành trong tình bạn lẫn tình yêu"],
    canLuuY: ["Hay bướng khi đã quyết, khó đổi ý ngay cả khi có lý do tốt", "Ngại thay đổi, thích ở lại vùng quen thuộc", "Đôi khi quá gắn với đồ vật, thói quen hay sự thoải mái", "Giận thì ít nói, cất trong lòng rất lâu"],
    congViec: "Con hợp những việc cần sự đều đặn, chất lượng và cảm giác về giá trị thật. Con làm chậm nhưng ít sai, và người ta yên tâm giao phần quan trọng cho con. Môi trường ổn định, rõ ràng giúp con phát huy nhất.",
    ngheGoiY: ["Tài chính, kế toán, đầu tư thận trọng", "Đầu bếp, pha chế, ẩm thực", "Thiết kế nội thất, thủ công mỹ nghệ", "Bất động sản", "Làm vườn, nông nghiệp sạch", "Âm nhạc, nghệ thuật biểu diễn giọng hát"],
    tinhYeu: "Con yêu chậm rãi, bằng hành động nhỏ đều đặn: nấu một bữa, nhớ một thói quen, ở bên khi cần. Con cần cảm giác an toàn và sự tiếp xúc gần gũi. Một khi đã tin thì con ở lại rất lâu.",
    banBe: "Bạn bè ít nhưng thân sâu, con là người họ nhớ đến khi cần một bữa ăn ngon hay một lời khuyên chắc chắn.",
    loiKhuyen: "Thỉnh thoảng con thử đổi một thói quen nhỏ, chỉ một thôi. Cuộc sống hay mang quà đến cho người chịu mở cửa sổ."
  },
  { // Song Tử
    tongQuan: "Con là cơn gió tò mò: thấy gì cũng muốn hỏi, nghe gì cũng muốn nối với một điều khác. Song Tử do Thuỷ Tinh cai quản nên đầu óc con linh hoạt, lời nói nhanh, khéo kết nối người với người. Con có thể nói chuyện với đủ loại người và học mọi thứ khá mau. Mặt khác, tâm trí con hay chạy trước, đôi khi một lúc cầm nhiều dây mà chưa kịp buộc hết.",
    diemManh: ["Thông minh, học nhanh, nắm ý rất tinh", "Giao tiếp duyên dáng, dễ làm quen", "Hài hước, có sức làm không khí nhẹ đi", "Thích nghi tốt với thay đổi", "Khéo kết nối, truyền đạt ý tưởng phức tạp thành lời dễ hiểu"],
    canLuuY: ["Dễ phân tán, bắt đầu nhiều việc cùng lúc", "Có lúc nói hai giọng khác nhau tuỳ người, dễ bị hiểu nhầm", "Ngại những cảm xúc nặng, hay đùa cho qua", "Cần học cách ở lại với một việc đến cùng"],
    congViec: "Con hợp việc có nhiều tương tác, nhiều thông tin và nhiều thay đổi. Con giỏi viết, nói, dạy, dịch và kết nối. Một công việc đơn điệu quá lâu sẽ làm con héo, nên hãy tìm chỗ có đa dạng.",
    ngheGoiY: ["Viết lách, báo chí, nội dung", "Giảng dạy, đào tạo", "Truyền thông, quan hệ công chúng", "Phiên dịch, thương mại", "Lập trình, phân tích dữ liệu", "Chăm sóc khách hàng"],
    tinhYeu: "Con cần một người bạn đời trước khi là người yêu: nói chuyện được hàng giờ, cười chung được. Con thích sự mới mẻ, đùa giỡn và trí tuệ. Cảm xúc sâu thì con cần thời gian để gọi tên.",
    banBe: "Con có nhiều nhóm bạn khác nhau và là sợi dây nối họ lại. Chỉ cần nhớ hỏi thăm sâu hơn một chút, bạn sẽ thấy con quý họ biết bao.",
    loiKhuyen: "Mỗi ngày con chọn một việc và đi tới cùng, dù nhỏ. Cảm giác hoàn thành là thứ con hay quên mà rất cần."
  },
  { // Cự Giải
    tongQuan: "Con là người của mái nhà và ký ức: nhạy với cảm xúc của người xung quanh, nhớ lâu những điều nhỏ. Cự Giải do Mặt Trăng cai quản nên con lên xuống theo nhịp trăng, cảm nhận trước khi suy nghĩ. Con có lớp vỏ cứng bên ngoài vì bên trong rất mềm. Khi con tin ai, con chăm sóc họ như người nhà.",
    diemManh: ["Thấu cảm, đọc được tâm trạng người khác rất nhanh", "Chăm sóc chu đáo, biết làm người khác thấy được che chở", "Trí nhớ tình cảm tốt, giữ gìn kỷ niệm và truyền thống", "Trực giác nhạy bén", "Trung thành và biết vun vén gia đình, nhóm thân"],
    canLuuY: ["Dễ tổn thương, hay nghĩ lời nói vô tình là nhắm vào mình", "Hay thu mình vào vỏ khi bị buồn", "Có lúc bám vào quá khứ khó buông", "Lo lắng cho người khác nhiều đến mức quên bản thân"],
    congViec: "Con làm tốt ở nơi coi trọng con người, sự chăm sóc và cảm giác như một gia đình. Con có khiếu nuôi dưỡng, từ việc nuôi một đội đến nuôi một dự án. Môi trường quá lạnh lùng, cạnh tranh gay gắt dễ làm con mệt.",
    ngheGoiY: ["Giáo viên mầm non, tiểu học", "Điều dưỡng, tư vấn tâm lý", "Nhân sự, chăm sóc cộng đồng", "Ẩm thực gia đình, nhà hàng nhỏ", "Bất động sản, trang trí nhà", "Lưu trữ, bảo tàng, viết hồi ký"],
    tinhYeu: "Con yêu bằng sự quan tâm tỉ mỉ và cần được yêu lại bằng sự dịu dàng. Con muốn một tổ ấm thật sự, nơi con được là chính mình. Con thương rất sâu nhưng cần thời gian để mở lòng.",
    banBe: "Bạn bè coi con như người nhà, hay tìm đến con để tâm sự. Con nhớ sinh nhật và những điều nhỏ mà người khác quên.",
    loiKhuyen: "Khi buồn, con cho phép mình nói ra một câu thật với người tin cậy. Vỏ cứng là để che chở, đừng để nó thành bức tường."
  },
  { // Sư Tử
    tongQuan: "Con có ánh sáng riêng: ấm, rộng lượng và thích được toả ra. Sư Tử do Mặt Trời cai quản, tức là con mang chất trung tâm, sáng tạo, muốn sống là chính mình rực rỡ nhất. Con có trái tim lớn, thích tạo niềm vui cho mọi người. Khi con được ghi nhận, con cho đi rất nhiều.",
    diemManh: ["Hào phóng, chân thành, thích chia sẻ niềm vui", "Có sức lôi cuốn và khả năng dẫn dắt tự nhiên", "Sáng tạo, thích biểu đạt qua nghệ thuật hoặc trình diễn", "Trung thành, đứng ra bảo vệ người mình thương", "Tự tin, dám thể hiện mình"],
    canLuuY: ["Cần được công nhận, thiếu lời khen dễ buồn", "Lòng tự trọng cao nên khó nhận mình sai", "Đôi khi muốn mọi thứ theo cách của mình", "Dễ giận khi bị phớt lờ hoặc chê giữa đông người"],
    congViec: "Con hợp những vai nổi bật, nơi sáng kiến và cá tính được nhìn thấy. Con là người dẫn nhóm có tâm, biết khích lệ và làm nhóm thấy mình quan trọng. Con cần được tin tưởng và có chỗ để sáng tạo.",
    ngheGoiY: ["Quản lý, lãnh đạo đội nhóm", "Diễn viên, MC, người dẫn chương trình", "Giáo viên, người hướng dẫn", "Thiết kế, sáng tạo nội dung", "Tổ chức sự kiện", "Marketing, thương hiệu cá nhân"],
    tinhYeu: "Con yêu nồng nhiệt, lãng mạn và hào phóng, thích những cử chỉ có chút kịch tính dễ thương. Con cần được trân trọng và khen thật lòng. Đổi lại, con làm người mình yêu thấy mình là người đặc biệt nhất.",
    banBe: "Con là trung tâm vui của nhóm, người tổ chức và cổ vũ. Bạn bè thương con vì tấm lòng rộng.",
    loiKhuyen: "Con thử nhường sân khấu cho người khác một lần. Ánh sáng chia ra không hề nhỏ đi, nó còn sáng hơn."
  },
  { // Xử Nữ
    tongQuan: "Con là người của sự chu đáo: để ý chi tiết, thích mọi thứ gọn gàng, hữu ích và ngày một tốt hơn. Xử Nữ do Thuỷ Tinh cai quản, nhưng khác Song Tử, con dùng trí óc để phân tích, sắp xếp và sửa chữa. Con khiêm tốn, hay lặng lẽ làm hơn nói. Nhiều khi người ta chỉ nhận ra con quan trọng khi thiếu con.",
    diemManh: ["Tỉ mỉ, cẩn thận, ít để lọt lỗi", "Thực tế và biết cách làm cho mọi việc trơn tru", "Hay giúp người, hướng tới sự hữu ích", "Phân tích sắc, giải quyết vấn đề giỏi", "Chăm sóc sức khoẻ và thói quen sống lành mạnh"],
    canLuuY: ["Hay quá khắt khe với chính mình và người khác", "Lo xa, dễ nghĩ nhiều trước khi ngủ", "Khó khen mình, thường nhìn chỗ chưa hoàn hảo", "Ngại nhờ vả vì sợ làm phiền"],
    congViec: "Con làm xuất sắc những việc cần độ chính xác, quy trình và chăm sóc chi tiết. Con là người giữ chất lượng cho cả nhóm. Điều con cần là được biết rằng đủ tốt cũng đã rất tốt.",
    ngheGoiY: ["Y tế, dinh dưỡng, dược", "Kế toán, kiểm toán, kiểm thử phần mềm", "Biên tập, hiệu đính", "Nghiên cứu, phân tích dữ liệu", "Quản trị vận hành, quy trình", "Thủ công tinh xảo, sửa chữa"],
    tinhYeu: "Con thể hiện thương bằng việc làm: quan tâm sức khoẻ, giúp việc, nhớ chi tiết người kia thích. Con chậm mở lòng và cần cảm giác đáng tin. Một người ghi nhận những điều nhỏ con làm sẽ làm con ấm lên rất nhiều.",
    banBe: "Bạn bè nhờ con khi cần lời khuyên thực tế. Con ít ồn ào nhưng luôn có mặt lúc người ta cần.",
    loiKhuyen: "Mỗi tối con viết một điều mình đã làm tốt trong ngày. Con kỹ với đời, nhưng cũng đáng được dịu với chính mình."
  },
  { // Thiên Bình
    tongQuan: "Con là người của sự cân bằng: thích hoà thuận, đẹp đẽ và công bằng. Thiên Bình do Kim Tinh cai quản nên con có mắt thẩm mỹ, nói chuyện lịch thiệp và khéo làm người khác thấy dễ chịu. Con hay nhìn được cả hai phía của vấn đề. Cái giá là đôi khi con mất nhiều thời gian để chọn.",
    diemManh: ["Ngoại giao khéo, biết hoà giải", "Có gu thẩm mỹ và duyên dáng tự nhiên", "Công bằng, biết lắng nghe nhiều góc nhìn", "Hợp tác tốt, làm nhóm thấy nhẹ nhàng", "Lịch thiệp, tạo cảm giác dễ chịu cho người đối diện"],
    canLuuY: ["Hay lưỡng lự, khó quyết khi có nhiều lựa chọn", "Ngại xung đột nên đôi khi nuốt lời cần nói", "Dễ chiều lòng người khác quá mức", "Cần sự ăn ý, cô đơn lâu dễ chạnh lòng"],
    congViec: "Con hợp những việc cần làm việc với con người, thương lượng và cái đẹp. Con làm dịu mâu thuẫn và giúp nhóm đi cùng nhau. Có một đối tác ăn ý thì con làm tốt gấp đôi.",
    ngheGoiY: ["Luật, hoà giải, trọng tài", "Thiết kế, thời trang, nghệ thuật", "Ngoại giao, quan hệ đối tác", "Tư vấn, nhân sự", "Quản lý khách sạn, sự kiện", "Biên tập hình ảnh, thẩm mỹ"],
    tinhYeu: "Con yêu thích sự đồng hành, lãng mạn tinh tế và những cuộc trò chuyện dịu dàng. Con muốn một quan hệ công bằng, hai người cùng cho và nhận. Con ghét sự thô lỗ và những tranh cãi gay gắt kéo dài.",
    banBe: "Con là người bạn dễ chịu, biết cách làm cho cả nhóm hoà hợp. Con quý những buổi gặp nhẹ nhàng, đẹp đẽ.",
    loiKhuyen: "Khi lưỡng lự, con đặt giới hạn thời gian cho việc chọn, rồi tin vào lựa chọn đầu của tim. Không chọn cũng là một lựa chọn."
  },
  { // Bọ Cạp
    tongQuan: "Con là chiều sâu: ít nói nhưng thấy nhiều, cảm nhận mạnh và muốn biết sự thật bên dưới bề mặt. Bọ Cạp truyền thống do Hoả Tinh cai quản, hiện đại thêm Diêm Vương Tinh, nên con có sức mạnh nội tâm, ý chí bền và khả năng tái sinh sau thử thách. Con chọn người tin rất kỹ. Khi con đã mở lòng, đó là mở lòng thật.",
    diemManh: ["Ý chí mạnh, đã quyết là làm đến cùng", "Trực giác sắc, nhìn thấu động cơ phía sau", "Trung thành và sâu sắc trong các mối quan hệ", "Tập trung cao, nghiên cứu đến tận gốc", "Hồi phục mạnh mẽ sau mất mát"],
    canLuuY: ["Hay giấu cảm xúc, người khác khó đoán được con", "Dễ nghi ngờ khi chưa đủ tin", "Có thể giữ lòng thù lâu hơn cần thiết", "Muốn kiểm soát khi thấy bất an"],
    congViec: "Con làm giỏi những việc cần đào sâu, giữ bí mật và chịu áp lực, thường thích đứng sau hậu trường và có ảnh hưởng thật hơn là danh tiếng. Con không sợ vấn đề nặng, thậm chí hợp với những tình huống khủng hoảng. Con cần việc có ý nghĩa thật, không thích làm hời hợt.",
    ngheGoiY: ["Điều tra, nghiên cứu, phân tích", "Tâm lý trị liệu, tư vấn", "Tài chính, quản trị rủi ro", "Y khoa, phẫu thuật", "Bảo mật thông tin", "Viết trinh thám, làm phim"],
    tinhYeu: "Con yêu mãnh liệt, trọn vẹn hoặc không. Con cần sự trung thực và cảm giác an toàn để buông bớt lớp phòng thủ. Khi được tin, con là người gắn bó sâu nhất.",
    banBe: "Con ít bạn nhưng là bạn thật. Người ta biết con giữ lời và giữ bí mật.",
    loiKhuyen: "Con thử nói sớm một điều làm con khó chịu thay vì để nó âm ỉ. Nói ra thường nhẹ hơn con tưởng."
  },
  { // Nhân Mã
    tongQuan: "Con là người của đường chân trời: thích khám phá, học hỏi và đi tìm ý nghĩa. Nhân Mã do Mộc Tinh cai quản, mang chất lạc quan, rộng mở và tin vào điều tốt phía trước. Con thẳng tính, vui vẻ, thích tự do. Con thường cảm thấy cuộc sống là một chuyến phiêu lưu đáng đi.",
    diemManh: ["Lạc quan, truyền niềm tin cho người khác", "Hiểu biết rộng, thích học và chia sẻ", "Cởi mở, dễ chấp nhận khác biệt", "Hài hước, thẳng thắn, ít vòng vo", "Dám thử nơi mới, việc mới"],
    canLuuY: ["Hay hứa nhiều hơn làm được do quá hào hứng", "Nói thẳng đôi lúc thành vô ý", "Ngại bị ràng buộc nên dễ bỏ giữa chừng", "Có thể xem nhẹ chi tiết thực tế"],
    congViec: "Con hợp việc có tự do, tầm nhìn xa và cơ hội học hỏi hay đi lại. Con truyền cảm hứng tốt và thích dạy hoặc dẫn dắt bằng lý tưởng. Quy trình chật chội và kiểm soát từng chi tiết dễ làm con ngột.",
    ngheGoiY: ["Du lịch, hướng dẫn viên", "Giảng dạy đại học, đào tạo", "Xuất bản, truyền thông quốc tế", "Luật, triết học, tôn giáo học", "Thể thao ngoài trời", "Kinh doanh xuyên biên giới"],
    tinhYeu: "Con cần một người bạn đồng hành cùng khám phá, tự do và tin nhau. Con yêu thẳng thắn, vui vẻ, ghét bị giữ chặt. Một người cho con không gian và cùng con cười là người hợp nhất.",
    banBe: "Bạn bè đến từ nhiều nơi, con hay rủ đi chơi và kể những chuyện hay. Con thật lòng và dễ tha thứ.",
    loiKhuyen: "Trước khi nhận lời mới, con xem mình còn lời hứa nào chưa xong. Làm trọn một điều, lòng con sẽ nhẹ để đi xa."
  },
  { // Ma Kết
    tongQuan: "Con là người leo núi: kiên trì, có kế hoạch và tin vào sức mạnh của từng bước nhỏ. Ma Kết do Thổ Tinh cai quản nên con trưởng thành sớm, có trách nhiệm và coi trọng danh dự. Người ta thấy ở con sự vững vàng, đôi khi nghiêm nghị bên ngoài nhưng khô hài kín đáo bên trong. Con thường nở muộn mà bền.",
    diemManh: ["Kỷ luật và trách nhiệm cao", "Kiên trì, có tầm nhìn dài hạn", "Thực tế, biết lập kế hoạch cụ thể", "Đáng tin, giữ lời", "Chịu áp lực tốt, càng lớn càng vững"],
    canLuuY: ["Hay làm việc quá sức, quên nghỉ ngơi", "Khó bộc lộ cảm xúc mềm, dễ tỏ ra lạnh", "Tự đặt kỳ vọng cao, dễ khắt khe với mình", "Có lúc lo nhiều về thành tựu mà quên niềm vui nhỏ"],
    congViec: "Con thuộc về những công việc cần xây dựng, tổ chức và trách nhiệm lâu dài. Con thăng tiến bằng uy tín. Con nên nhớ cho mình thời gian chơi, vì người leo bền cũng cần ngắm cảnh.",
    ngheGoiY: ["Quản trị, điều hành doanh nghiệp", "Tài chính, ngân hàng", "Kỹ sư, kiến trúc, xây dựng", "Luật, hành chính công", "Dự án dài hạn, quản lý rủi ro", "Nghiên cứu khoa học"],
    tinhYeu: "Con chậm mở lòng nhưng nghiêm túc và bền. Con thể hiện yêu bằng sự có mặt, bằng việc lo cho tương lai chung. Con trân trọng người hiểu được sự dịu dàng sau vẻ ngoài điềm tĩnh.",
    banBe: "Bạn bè ít mà chắc, con là người đáng tin để nhờ vào những lúc khó. Con ấm áp hơn vẻ ngoài rất nhiều.",
    loiKhuyen: "Mỗi tuần con xếp một khoảng thời gian không mục tiêu. Nghỉ ngơi cũng là một cách xây."
  },
  { // Bảo Bình
    tongQuan: "Con là người nhìn đời từ một góc riêng: độc lập, sáng tạo và quan tâm đến cộng đồng. Bảo Bình truyền thống do Thổ Tinh cai quản, hiện đại thêm Thiên Vương Tinh, nên con vừa có nền nếp vừa có tính đột phá. Con thích ý tưởng mới, tự do suy nghĩ và những mối bạn cùng chí hướng. Bên ngoài có thể hơi xa cách, bên trong là trái tim lớn cho nhân loại.",
    diemManh: ["Độc đáo, nghĩ ngoài khuôn", "Cởi mở, tôn trọng sự khác biệt", "Tư duy logic, giỏi nhìn bức tranh lớn", "Hướng tới điều tốt cho cộng đồng", "Trung thành với bạn bè và lý tưởng"],
    canLuuY: ["Dễ tỏ ra xa cách khi cần gần", "Bướng với ý kiến của mình, ít chịu nhượng", "Ngại cảm xúc quá mạnh, hay chuyển sang lý trí", "Đôi khi quên những nhu cầu nhỏ của người thân"],
    congViec: "Con hợp những lĩnh vực đổi mới, công nghệ và công việc có ý nghĩa xã hội. Con làm tốt khi được tự do cách làm và gặp những người cùng chí hướng. Cấp bậc cứng nhắc dễ làm con mất hứng.",
    ngheGoiY: ["Công nghệ, lập trình, khoa học dữ liệu", "Nghiên cứu, phát minh", "Hoạt động xã hội, tổ chức cộng đồng", "Thiết kế hệ thống, sản phẩm số", "Truyền thông giáo dục", "Kinh tế xã hội, chính sách"],
    tinhYeu: "Con cần một người bạn trước, một người tình sau, và cần giữ được không gian riêng. Con yêu bằng sự tôn trọng và những cuộc trò chuyện không giống ai. Người hiểu sự độc lập của con sẽ được con thương rất bền.",
    banBe: "Con có mạng lưới bạn đa dạng, thích những nhóm có cùng mối quan tâm. Bạn bè quý con vì con không phán xét.",
    loiKhuyen: "Thỉnh thoảng con nói cho người thân biết cảm xúc, dù chỉ một câu. Họ không đọc được trong đầu con đâu."
  },
  { // Song Ngư
    tongQuan: "Con là đại dương: dịu dàng, giàu trí tưởng tượng và thấm cảm xúc của cả thế giới. Song Ngư truyền thống do Mộc Tinh cai quản, hiện đại thêm Hải Vương Tinh, nên con có chất lãng mạn, thiên về tâm linh và nghệ thuật. Con thương người dễ dàng và tha thứ nhiều. Cần học cách giữ ranh giới để không bị cuốn đi.",
    diemManh: ["Giàu lòng trắc ẩn, thương người thật sự", "Trí tưởng tượng và khiếu nghệ thuật phong phú", "Trực giác mạnh, thấy điều chưa ai nói", "Dịu dàng, biết tha thứ", "Thích nghi mềm mại với hoàn cảnh"],
    canLuuY: ["Dễ hấp thụ cảm xúc người khác và thấy mệt", "Hay mơ mộng, đôi khi né tránh thực tế khó", "Khó nói không, dễ bị lợi dụng lòng tốt", "Có lúc chọn trốn vào tưởng tượng khi bị áp lực, và hay quên giờ giấc"],
    congViec: "Con làm tốt ở những việc cần sáng tạo, thấu cảm và chăm sóc (nghệ thuật, âm nhạc, giảng dạy, trị liệu). Con cần môi trường mềm và có ý nghĩa, không quá khắc nghiệt. Có người giúp phần thực tế, con tỏa sáng rất đẹp.",
    ngheGoiY: ["Nghệ thuật, âm nhạc, điện ảnh", "Chăm sóc sức khoẻ, trị liệu", "Công tác xã hội, thiện nguyện", "Viết văn, thơ, kịch bản", "Nhiếp ảnh, thiết kế", "Tư vấn tinh thần, thiền, yoga"],
    tinhYeu: "Con yêu bằng cả trái tim, mơ về một mối quan hệ như chuyện cổ tích. Con cần sự dịu dàng và thật lòng. Con nên chọn người cho con cảm giác an toàn, không để con phải đoán.",
    banBe: "Con là người bạn biết lắng nghe, ai buồn cũng tìm tới con. Chỉ nhớ để lại một ít sức cho mình.",
    loiKhuyen: "Con tập nói không nhẹ nhàng với một việc nhỏ. Giữ được mình, con mới thương người lâu được."
  }
];

export const MAT_TRANG = [
  { camXuc: "Cảm xúc của con đến nhanh như tia lửa: vui là bừng lên, giận là bốc lên, rồi tan cũng nhanh. Con cần cảm giác được tự do hành động theo nhịp lòng. Nếu bị kìm lại, con dễ sốt ruột.", canGi: "Khi buồn con cần vận động: đi bộ nhanh, chạy, đánh một trận bóng. Làm cho người nóng lên rồi tâm trí cũng nhẹ.", loiKhuyen: "Cho lửa trong lòng một lối ra lành mạnh trước khi nó tìm lối khác." },
  { camXuc: "Cảm xúc của con chậm, êm và sâu như đất ấm. Con thấy bình yên nhờ những điều quen thuộc: bữa ngon, chiếc ghế quen, giọng nói thân. Thay đổi đột ngột làm lòng con chao đảo lâu hơn người khác.", canGi: "Khi buồn con cần sự thoải mái cho giác quan: món ăn nóng, tắm nước ấm, chăn mềm, và một người ở gần không cần nói nhiều.", loiKhuyen: "Chăm cơ thể là cách con chăm tâm hồn." },
  { camXuc: "Con xử lý cảm xúc bằng lời và ý nghĩ: nói ra, viết ra, phân tích rồi mới thấy rõ. Tâm trạng đổi khá nhanh, sáng một kiểu chiều một kiểu. Con ghét cảm giác bị nhốt trong một bầu không khí nặng.", canGi: "Khi buồn con cần một người để trò chuyện, hoặc một trang giấy để viết ra. Chỉ cần gọi tên được cảm xúc là con đã nhẹ nhiều.", loiKhuyen: "Đừng chỉ phân tích, hãy để mình thật sự cảm một chút." },
  { camXuc: "Mặt Trăng ở nhà mình trong Cự Giải nên cảm xúc con sâu, dạt dào và có nhịp như thuỷ triều. Con nhạy với bầu không khí quanh mình và nhớ lâu cảm giác. Có những ngày con thu vào để tự chữa.", canGi: "Khi buồn con cần một nơi an toàn, món ăn quen từ nhà, và ai đó ôm hoặc nói một câu dịu dàng.", loiKhuyen: "Con không cần mạnh mẽ ngay, cứ nghỉ trong vỏ rồi hãy ra." },
  { camXuc: "Con cảm xúc ấm, rộng và thích được chia sẻ. Con cần được yêu thương và ghi nhận để thấy lòng sáng. Khi thiếu sự để ý, con dễ buồn kín dù ngoài mặt vẫn cười.", canGi: "Khi buồn con cần được ai đó thật sự thấy mình, một lời khen chân thành, hoặc làm điều gì sáng tạo cho vui lại.", loiKhuyen: "Tự khen mình một câu trước khi chờ người khác." },
  { camXuc: "Cảm xúc của con đi qua bộ lọc của lý trí: con muốn hiểu vì sao mình thấy vậy. Con yên tâm khi mọi thứ ngăn nắp và có việc để làm. Lo lắng là thói quen quen thuộc, nhất là về những điều chưa xong.", canGi: "Khi buồn con cần dọn dẹp, lập danh sách, làm một việc hữu ích nhỏ, và nhớ ngủ đủ. Có trật tự thì lòng yên.", loiKhuyen: "Không phải cảm xúc nào cũng cần được sửa, có cái chỉ cần được ngồi cạnh." },
  { camXuc: "Con cần hài hoà để thấy yên: cãi vã và bầu không khí căng làm con mất sức. Con cảm nhận qua mối quan hệ, dễ soi mình qua mắt người khác. Có người bên cạnh thì tâm trạng ổn hơn nhiều.", canGi: "Khi buồn con cần ở cạnh người dịu dàng, một không gian đẹp và yên, âm nhạc nhẹ. Cái đẹp chữa lành cho con.", loiKhuyen: "Hỏi lòng mình muốn gì trước khi hỏi người khác nghĩ gì." },
  { camXuc: "Cảm xúc của con sâu và mãnh liệt, thường giấu bên dưới mặt nước phẳng. Con thấy mạnh, nhớ lâu và không chịu những điều giả tạo. Khi tin ai, con trao cả thế giới nội tâm.", canGi: "Khi buồn con cần một mình đủ lâu, rồi một người an toàn để nói thật. Con cũng cần việc có thể dồn sức vào, như viết hay tập luyện.", loiKhuyen: "Cảm xúc nói ra sớm thường nhẹ hơn khi để lắng." },
  { camXuc: "Con vui bằng sự mở rộng: đi, học, tin vào ngày mai. Cảm xúc của con thường lạc quan và thích tự do. Khi bị bó buộc hay mất niềm tin, con thấy tối và muốn chạy đi xa.", canGi: "Khi buồn con cần không gian rộng: ra ngoài trời, đi đâu đó, hoặc đọc một điều mở mắt. Một người bạn biết cười cùng con cũng đủ, miễn có một người cho con nói thật chứ không chỉ đùa cho qua.", loiKhuyen: "Ở lại với cảm giác khó một chút trước khi chạy tìm niềm vui mới." },
  { camXuc: "Cảm xúc của con kín đáo và có kỷ luật: con thấy mà ít nói. Con dễ gánh việc và quên rằng mình cũng cần được chăm. Lòng con ấm nhưng lớp ngoài có vẻ lạnh.", canGi: "Khi buồn con hay tự lo một mình; con cần được giao bớt việc, nghỉ thật sự, và một người cho phép con yếu mềm mà không bình phẩm. Con hay giấu sự nhạy cảm sau những câu đùa khô.", loiKhuyen: "Nhờ giúp đỡ không làm con kém vững đi." },
  { camXuc: "Con xử lý cảm xúc với một khoảng cách nhất định: thích hiểu bằng lý trí và cần không gian. Cảm xúc sâu thì có, chỉ là con ít khi thể hiện trực tiếp. Bị ép bộc lộ làm con càng lùi lại.", canGi: "Khi buồn con cần ở một mình một lát, rồi trò chuyện với bạn cùng chí hướng. Hoạt động sáng tạo hay giúp một việc chung cũng nâng tâm trạng.", loiKhuyen: "Nói với người thân một câu về điều con đang cảm." },
  { camXuc: "Cảm xúc của con như nước: thấm, dâng và hoà vào người xung quanh. Con nhạy tới mức đôi khi khó phân biệt đâu là của mình. Con cần những khoảng riêng để rửa sạch.", canGi: "Khi buồn con cần yên tĩnh, nước (tắm, đi gần sông biển), âm nhạc và giấc ngủ đủ. Làm nghệ thuật giúp cảm xúc có chỗ chảy.", loiKhuyen: "Con xin phép ở một mình một chút mà không cần giải thích." }
];

export const CUNG_MOC = [
  { anTuong: "Người ta thấy ở con năng lượng, sự thẳng thắn và dáng vẻ sẵn sàng. Con mang cảm giác tự tin, hơi nhanh và hơi có sức xông pha. Lần đầu gặp, ai cũng thấy con là người dám.", phongCach: "Con bước vào phòng nhanh, ánh mắt thẳng, thường đã nhìn thấy chỗ cần làm. Dáng đi dứt khoát.", loiKhuyen: "Chậm lại một nhịp khi chào người mới, để họ kịp thấy nụ cười của con." },
  { anTuong: "Người ta thấy ở con sự điềm tĩnh, vững vàng và dễ chịu. Con tạo cảm giác an toàn, hơi chậm nhưng chắc. Lần đầu gặp, ai cũng nghĩ con là người đáng tin.", phongCach: "Con bước vào phòng thong thả, dáng ổn định, giọng trầm ấm. Thường ăn mặc thoải mái và có gu.", loiKhuyen: "Cho người ta biết con vui, vì vẻ bình thản của con đôi khi khiến họ đoán không ra." },
  { anTuong: "Người ta thấy ở con sự nhanh nhẹn, tò mò và vui vẻ. Con trông trẻ, hoạt bát, hay hỏi. Lần đầu gặp, ai cũng thấy con nói chuyện rất dễ.", phongCach: "Con bước vào phòng với ánh mắt tò mò, tay chân linh hoạt, bắt chuyện ngay với ai đó.", loiKhuyen: "Dừng lại nghe sâu hơn một chút, người ta sẽ thấy con không chỉ lanh mà còn thật." },
  { anTuong: "Người ta thấy ở con sự dịu dàng, quan tâm và hơi dè dặt. Con tạo cảm giác như người có thể tâm sự. Lần đầu gặp, ai cũng thấy con nhẹ nhàng, hơi e ấp.", phongCach: "Con bước vào phòng chậm, quan sát trước, tìm chỗ thấy an toàn rồi mới hoà vào.", loiKhuyen: "Mở lòng sớm hơn một chút, người ta muốn gần con hơn con nghĩ." },
  { anTuong: "Người ta thấy ở con sự ấm áp, tự tin và nổi bật. Con có phong thái, dễ được chú ý. Lần đầu gặp, ai cũng thấy con có ánh sáng riêng.", phongCach: "Con bước vào phòng đầu thẳng, nụ cười rộng, dáng có chút trình diễn. Chuyện trò sôi nổi và hào phóng.", loiKhuyen: "Chia sân khấu cho người mới, họ sẽ nhớ con nhiều hơn." },
  { anTuong: "Người ta thấy ở con sự chỉn chu, kín đáo và đáng tin. Con có vẻ khiêm tốn, quan sát kỹ. Lần đầu gặp, ai cũng thấy con gọn gàng và cẩn trọng.", phongCach: "Con bước vào phòng nhẹ, nhìn kỹ xung quanh, ăn mặc gọn và sạch. Nói ít nhưng đúng ý.", loiKhuyen: "Cho người ta thấy phần vui của con, không chỉ phần nghiêm túc." },
  { anTuong: "Người ta thấy ở con sự dễ mến, lịch thiệp và có duyên. Con tạo cảm giác hài hoà, dễ làm quen. Lần đầu gặp, ai cũng thấy con ăn nói êm.", phongCach: "Con bước vào phòng nhẹ nhàng, nụ cười đúng lúc, dáng cân đối, để ý cả cách trình bày của căn phòng.", loiKhuyen: "Nói ý của mình sớm hơn, người ta thích con thật hơn con lịch sự." },
  { anTuong: "Người ta thấy ở con sự kín đáo, cuốn hút và có chút bí ẩn. Ánh mắt con sâu, khiến người ta tò mò. Lần đầu gặp, ai cũng thấy con có sức nặng.", phongCach: "Con bước vào phòng trầm, quan sát cả phòng trước khi nói, ít cười nhưng nụ cười có sức.", loiKhuyen: "Một nụ cười sớm sẽ làm người ta bớt dè chừng con." },
  { anTuong: "Người ta thấy ở con sự cởi mở, vui vẻ và lạc quan. Con trông như người thích phiêu lưu, nói chuyện thẳng. Lần đầu gặp, ai cũng thấy con dễ gần và hào sảng.", phongCach: "Con bước vào phòng sải bước, cười lớn, thường mang theo một câu chuyện hay chuyến đi vừa rồi.", loiKhuyen: "Nói chậm lại một chút, ý hay của con sẽ thấm hơn." },
  { anTuong: "Người ta thấy ở con sự nghiêm túc, chín chắn và đáng nể. Con có vẻ trưởng thành, ít nói, giữ đúng mực. Lần đầu gặp, ai cũng thấy con là người có trách nhiệm.", phongCach: "Con bước vào phòng chững chạc, ăn mặc chỉn chu, mỉm cười kín đáo và quan sát trước.", loiKhuyen: "Cho phép mình đùa một câu, người ta sẽ thấy ngay phần ấm của con." },
  { anTuong: "Người ta thấy ở con sự độc đáo, thân thiện nhưng hơi giữ khoảng cách. Con có điểm khác lạ, dễ nhớ. Lần đầu gặp, ai cũng thấy con khá riêng.", phongCach: "Con bước vào phòng với dáng thoải mái, ăn mặc có nét riêng, chào mọi người nhưng không dính vào ai quá.", loiKhuyen: "Hỏi thăm riêng một người, sự gần gũi ấy làm khoảng cách tan nhanh." },
  { anTuong: "Người ta thấy ở con sự dịu dàng, mơ màng và dễ thương. Con có ánh mắt hiền, tạo cảm giác như người hiểu mình. Lần đầu gặp, ai cũng thấy con mềm.", phongCach: "Con bước vào phòng nhẹ như không, ánh mắt xa xăm, hay lạc vào suy nghĩ rồi mỉm cười.", loiKhuyen: "Nói rõ điều mình cần, người ta sẵn lòng giúp nhưng không đọc được ý." }
];

export const SAO_THUY = [
  "Con nghĩ nhanh, nói thẳng, quyết định trong một nhịp. Con học tốt qua việc làm thử hơn là ngồi nghe dài. Đôi khi ý đến trước khi con kịp cân nhắc, nên hãy đọc lại một lần.",
  "Con nghĩ chậm và chắc, cân nhắc kỹ rồi mới nói, nói thì ít mà trúng. Con học tốt bằng cách chạm, thử và lặp lại. Một khi con đã nắm thì rất khó quên.",
  "Con ở đúng chỗ của mình: nhanh trí, thích hỏi, nói chuyện linh hoạt. Con học tốt bằng đọc nhiều, trao đổi nhiều. Cần nhớ chọn lọc để đầu óc không quá tải.",
  "Con nghĩ bằng cảm giác và ký ức (nhớ cảm xúc của cuộc trò chuyện rất lâu), nói ra thường dịu và hơi dè chừng lúc đầu. Con học tốt khi thấy an toàn và gắn với câu chuyện. Hãy tin trực giác nhưng kiểm lại bằng sự kiện.",
  "Con nghĩ bằng bức tranh lớn và nói với sự tự tin, có chút kịch tính. Con học tốt khi được khơi sáng tạo. Hãy lắng nghe trọn câu của người khác trước khi kết luận.",
  "Con ở đúng sở trường: phân tích tinh, chú ý chi tiết, diễn đạt chính xác. Con học tốt bằng ghi chép và hệ thống hoá. Đừng để sự kỹ càng thành lo lắng quá mức.",
  "Con cân nhắc hai phía, nói lịch sự và khéo thuyết phục. Con học tốt qua thảo luận. Việc chọn đáp án cuối hơi lâu, nên đặt hạn cho mình.",
  "Con nghĩ sâu, nhìn xuyên qua bề mặt và giỏi tìm ra điều ẩn. Con nói ít nhưng có sức nặng, học tốt khi đào đến tận gốc. Đừng để sự nghi ngờ che mất điều tốt.",
  "Con nghĩ rộng, thích những ý lớn và bức tranh tổng thể. Con nói thẳng, hài hước, học tốt khi có tự do khám phá. Nhớ kiểm lại chi tiết trước khi hứa.",
  "Con nghĩ có hệ thống, thực tế, từng bước một và ít vội kết luận; con nói gọn, khô và hay hoài nghi lúc đầu. Học tốt qua kế hoạch rõ ràng. Cho phép mình đùa và mơ một chút.",
  "Con nghĩ độc đáo, thích ý tưởng mới và nhìn vấn đề từ góc lạ. Con nói logic, hay làm người khác bất ngờ. Học tốt bằng thử nghiệm và thảo luận với người cùng chí hướng.",
  "Con nghĩ bằng hình ảnh và cảm giác, ý đến như dòng nước. Con nói mềm, đôi khi ví von. Học tốt qua nghệ thuật, câu chuyện; nhớ viết ra để ý không trôi mất."
];

export const SAO_KIM = [
  "Con yêu thẳng, nhiệt và thích sự chủ động. Gu của con rực rỡ, mạnh, ít cầu kỳ. Con trân trọng người dám nói thích và dám theo đuổi.",
  "Sao Kim ở nhà: con yêu chậm, bền và thích giác quan, từ ăn ngon đến vải mềm. Gu của con trầm, chất lượng cao. Con trân trọng sự chung thuỷ và sự ấm cúng.",
  "Con yêu bằng trò chuyện, đùa giỡn và sự mới lạ, ngại cam kết nặng nề và gu có thể đổi theo thời gian. Gu của con nhẹ, thông minh, nhiều màu. Con trân trọng người làm con cười và luôn có chuyện để nói.",
  "Con yêu bằng sự chăm sóc, nhớ nhau và lòng bền bỉ, ít nói thành lời. Gu của con ấm, hoài niệm, mềm. Con trân trọng cảm giác như ở nhà bên người ấy; khi tổn thương con có thể dỗi hoặc im để được trấn an.",
  "Con yêu hào phóng, lãng mạn và thích được tự hào về người mình yêu. Gu của con sang, rực, có chút nổi bật. Con trân trọng lời khen chân thành và lòng tin.",
  "Con yêu bằng việc làm tận tâm, chu đáo, hơi nhút nhát khi bày tỏ và cần được trấn an. Gu của con sạch, tinh, tiết chế. Con trân trọng sự đáng tin và những chăm sóc nhỏ mỗi ngày.",
  "Sao Kim ở nhà: con yêu tinh tế, lịch thiệp và cần sự hài hoà. Gu của con thanh, cân đối, đẹp. Con trân trọng sự công bằng và cuộc trò chuyện dịu.",
  "Con yêu sâu, trọn vẹn và khó buông, có phần chiếm hữu và hay giữ kín lòng mình. Gu của con tối, quyến rũ, có chiều sâu. Con trân trọng sự thật lòng và gắn bó đến cùng.",
  "Con yêu tự do, vui và hay phiêu lưu. Gu của con phóng khoáng, màu đất ấm hoặc rực. Con trân trọng người cùng khám phá và không giữ chặt.",
  "Con yêu nghiêm túc, chậm mà bền. Gu của con cổ điển, chất lượng, tối giản. Con trân trọng sự trưởng thành và cam kết rõ ràng.",
  "Con yêu như bạn bè, tôn trọng khoảng riêng. Gu của con khác lạ, hiện đại. Con trân trọng sự độc lập và những cuộc trò chuyện hiếm có.",
  "Sao Kim đẹp nhất ở đây: con yêu dịu dàng, lãng mạn và vô điều kiện. Gu của con mơ, nhẹ, như tranh thuỷ mặc. Con trân trọng sự thấu hiểu không cần lời."
];

export const SAO_HOA = [
  "Sao Hoả ở nhà: con hành động nhanh, mạnh, trực diện. Động lực là thử thách và chiến thắng. Khi nóng, con bùng nhanh rồi nguôi nhanh, cần đếm ba trước khi nói.",
  "Con hành động chậm, đều và bền như đá. Động lực là sự an toàn và thành quả cụ thể. Khi bị ép, con bướng và im; một khi nổi giận thì rất mạnh.",
  "Con hành động bằng lời và ý tưởng, thích làm nhiều việc cùng lúc, giỏi dùng đôi tay (nhạc, trò chơi, câu đố). Động lực là sự tò mò và thay đổi, chán là sốt ruột. Khi nóng, con tranh luận nhanh và sắc, dễ làm đau bằng lời.",
  "Con hành động gián tiếp, theo cảm xúc, bảo vệ người thân rất kiên quyết. Động lực là sự an toàn của tổ ấm. Khi nóng, con thu vào hoặc dỗi, rồi lâu mới nói thật.",
  "Con hành động với sự tự tin và khí chất. Động lực là được ghi nhận và làm điều đáng tự hào. Khi nóng, con bùng to, tự ái cao, nhưng cũng mau độ lượng.",
  "Con hành động tỉ mỉ, có kế hoạch, ít khoe, khó chịu khi mọi thứ bừa bộn hay việc bị bỏ dở. Động lực là làm cho đúng và hữu ích. Khi nóng, con thành phê bình sắc sảo; thử nói điều mình cần thay vì chỉ ra lỗi.",
  "Con hành động khéo, cân nhắc kỹ nên đôi khi trì hoãn, và tránh đối đầu. Động lực là công bằng và hài hoà. Khi nóng, bực bội thường thành giận ngầm, mỉa nhẹ hoặc im lặng, nên cần học nói thẳng sớm.",
  "Sao Hoả ở nhà: con hành động bền, tập trung và chiến lược. Động lực là chiều sâu và kiểm soát. Khi nóng (nhất là khi bị phản bội hay đối xử bất công), con rất mạnh và nhớ lâu, nên tìm cách xả lành mạnh.",
  "Con hành động hào hứng, nhìn xa, thích cuộc đua, rất ghét bị gò tự do, và hay mở nhiều việc cùng lúc mà ít khi kịp xong hết. Động lực là tự do và ý nghĩa. Khi nóng, con nói to, nói thẳng đến vô ý (hoặc muốn bỏ đi làm việc khác), nhưng nhanh quên.",
  "Sao Hoả mạnh nhất ở đây: con hành động kỷ luật, có tham vọng và biết đợi. Động lực là mục tiêu dài hạn. Khi nóng, con lạnh và cứng; nhớ nghỉ để khỏi kiệt sức.",
  "Con hành động theo lý tưởng, bằng cách riêng và đôi khi khó đoán, thường đi đường vòng khôn khéo. Động lực là điều đúng và sự đổi mới. Con ít khi giận, nhưng bất công hay chuyện người yếu bị lợi dụng thì làm con nổi lên. Khi nóng, con lạnh và tách ra, cần có người nói chuyện.",
  "Con hành động mềm, theo cảm hứng, hay vòng qua thay vì đối đầu. Động lực là lòng thương và giấc mơ. Khi nóng (thường vì drama không đáng có), con chuyển thành buồn, trốn hoặc một cơn sóng cảm xúc, hãy tập nói rõ điều con cần."
];

export const SAO_MOC = [
  "May mắn đến khi con dám đi trước, thử mới và tin vào nỗ lực của mình. Con phát triển nhờ lòng can đảm và tinh thần tiên phong.",
  "May mắn đến qua sự kiên nhẫn, khiếu thẩm mỹ và cách quản lý tiền chắc chắn. Con phát triển bằng sự tích luỹ đều và biết hưởng thụ vừa phải.",
  "May mắn đến qua trò chuyện, bạn bè, mạng lưới quen biết, chữ nghĩa và học hỏi. Con phát triển nhờ tò mò, viết, nói và kết nối ý tưởng.",
  "May mắn đến qua sự chăm sóc, gia đình và trực giác. Con phát triển ở nơi có cảm giác như nhà, nơi con được nuôi và nuôi người khác.",
  "May mắn đến qua sự hào phóng, sáng tạo và lãnh đạo ấm áp. Con phát triển khi dám toả sáng mà không để cái tôi lấn át.",
  "May mắn đến qua sự giúp ích, kỹ năng và chăm chút chi tiết. Con phát triển nhờ làm việc cẩn thận, học nghề sâu và phục vụ tốt, và sẽ lớn nhanh hơn khi bớt nặng lời với chính mình lúc sai.",
  "May mắn đến qua đối tác, sự công bằng và ngoại giao. Con phát triển trong hợp tác, khi cùng nhau thì lớn hơn một mình.",
  "May mắn đến qua sự dấn thân, nghiên cứu sâu về tâm lý và chữa lành. Con phát triển nhờ dám đi qua những trải nghiệm sâu, đôi khi khó, và biến đổi bản thân.",
  "Mộc Tinh ở nhà: may mắn đến qua học hỏi, du lịch và niềm tin. Con phát triển ở những chân trời rộng, nơi tự do và ý nghĩa gặp nhau.",
  "May mắn đến qua kỷ luật, uy tín và kế hoạch dài hạn. Con phát triển từng bậc, vững chắc, nở muộn mà bền, thường gắn với vị thế và sự công nhận.",
  "May mắn đến qua sự độc đáo, cộng đồng và lý tưởng. Con phát triển khi tò mò về những điều khác thường, đem ý tưởng thử với thực tế, và kết nối với người cùng chí hướng.",
  "Mộc Tinh ở nhà theo truyền thống: may mắn đến qua lòng thương, nghệ thuật và niềm tin. Con phát triển khi giúp người khác, nghe theo trực giác, và coi hành trình quan trọng hơn đích đến."
];

export const SAO_THO = [
  "Bài học của con là dám khẳng định mình dù hay ngần ngại, và chấp nhận không phải lúc nào cũng đi đầu. Con cần kiên nhẫn với kết quả chậm và tự tin mà không cần chứng minh liên tục.",
  "Bài học của con là buông bớt sự bám víu vào thứ quen thuộc. Kỷ luật của con là tin rằng mình đủ đầy dù mọi thứ đổi; thay đổi từng chút một sẽ dễ hơn.",
  "Bài học của con là bớt ngại ngùng khi bày tỏ nhẹ nhàng, và chuyên sâu để đi đến cùng. Con cần kiên nhẫn để một ý tưởng thành việc, tin rằng điều mình biết đáng được chia sẻ.",
  "Bài học của con là biết nói điều mình cần, đặt ranh giới với những mối quan hệ làm mình kiệt sức, và cho phép mình yếu mềm. Con cần kiên nhẫn xây an toàn từng chút một thay vì tự gồng một mình.",
  "Bài học của con là toả sáng mà không cần xin phép. Con cần kiên nhẫn để tự tin lớn dần và vui chơi mà không thấy tội lỗi.",
  "Bài học của con là buông sự hoàn hảo và thấy ý nghĩa trong việc thường ngày. Con cần kiên nhẫn với chính mình, nghỉ ngơi cũng là một phần của việc tốt.",
  "Bài học của con là cam kết và tin vào phán đoán của mình mà không suy tính quá lâu, và không gánh những trách nhiệm không riêng của con. Con cần kiên nhẫn khi quyết định, tin rằng chọn xong là đủ.",
  "Bài học của con là mở lòng, buông nỗi đau cũ, đặt ranh giới vững và đón nhận sự đổi thay. Con cần kiên nhẫn tin người, và học rằng chia sẻ cảm xúc không làm con yếu.",
  "Bài học của con là để kỷ luật và cấu trúc cân lại sự thích tự do (cam kết học hỏi, đặt mục tiêu thực tế), nghi ngờ lành mạnh nhưng không mất niềm tin. Con cần kiên nhẫn với tương lai, và dịu dàng với những sai sót đã qua.",
  "Thổ Tinh ở nhà: bài học là trách nhiệm không cần thành gánh nặng. Con cần kiên nhẫn leo từng bậc và học nới tay với chuẩn mực quá cao.",
  "Thổ Tinh ở nhà theo truyền thống: bài học là tin vào cách nghĩ riêng và thử cái mới. Con cần kiên nhẫn để gần gũi thật sự mà vẫn giữ chất độc lập, vì tầm nhìn xã hội của con đôi khi làm con có vẻ xa cách.",
  "Bài học của con là đón nhận sự giúp đỡ, giữ ranh giới, tìm niềm tin riêng và không phán xét người khác. Con cần kiên nhẫn để biến giấc mơ thành bước nhỏ cụ thể, và cho mình được cần người khác."
];

export const NGUYEN_TO = {
  'Lửa': { troi: "Trong bản đồ của con Lửa rất nhiều: con nhiều nhiệt huyết, tự tin và thích hành động. Con sưởi ấm người xung quanh nhưng cũng dễ nóng và nhanh chán, nên nhớ nghỉ cho lửa khỏi cháy kiệt.", thieu: "Lửa trong con hơi ít, nên đôi khi con cần một tia để khởi động hoặc dám nói lên mong muốn. Thử làm điều gì đó vui, vận động hoặc nhóm lửa nhỏ cùng bạn bè." },
  'Đất': { troi: "Trong bản đồ của con Đất rất nhiều: con thực tế, bền và biết giữ gìn thứ hữu hình. Con vững chãi cho người khác dựa vào, chỉ cần nhớ cho mình những lúc nhẹ nhõm và thử điều mới.", thieu: "Đất trong con hơi ít, nên đôi khi con bay bổng hơn là làm. Thử tạo một thói quen nhỏ đều đặn, một lịch ngủ, một bữa ăn đúng giờ để có chỗ bám chân." },
  'Khí': { troi: "Trong bản đồ của con Khí rất nhiều: con nhanh trí, thích trò chuyện và nhìn được nhiều phía. Con kết nối người giỏi, nhưng có lúc nghĩ nhiều hơn cảm; nhớ để mình thở và chạm vào cảm xúc.", thieu: "Khí trong con hơi ít, nên đôi khi con thấy khó nói ra hay chưa có đủ góc nhìn. Thử trò chuyện với bạn, đọc thêm hoặc viết nhật ký để ý nghĩ lưu thông." },
  'Nước': { troi: "Trong bản đồ của con Nước rất nhiều: con thấu cảm, trực giác tinh và cảm xúc sâu. Con hiểu người rất tốt, chỉ cần giữ ranh giới để khỏi mệt vì cảm xúc của mọi người.", thieu: "Nước trong con hơi ít, nên đôi khi con chưa dừng lại cảm cho đủ. Thử dành chút thời gian yên tĩnh, nghe nhạc, hỏi mình đang thấy gì." }
};

export const TINH_CHAT = {
  'Khởi xướng': { troi: "Con có nhiều năng lượng khởi xướng: giỏi bắt đầu, thích dẫn dắt và không ngại đổi mới. Chỉ cần thêm chút kiên trì để đưa việc tới đích.", thieu: "Con ít chất khởi xướng nên đôi khi chờ người khác mở đầu. Thử bắt đầu một việc nhỏ trước, đà sẽ tới." },
  'Kiên định': { troi: "Con có nhiều chất kiên định: bền, trung thành và giữ được điều đã chọn. Nhớ cho mình linh hoạt khi hoàn cảnh đổi.", thieu: "Con ít chất kiên định nên dễ đổi hướng hoặc bỏ giữa chừng. Thử chọn một việc và giữ nó vài tuần, con sẽ thấy mình bền hơn tưởng." },
  'Linh hoạt': { troi: "Con có nhiều chất linh hoạt: thích nghi nhanh, cởi mở và nhìn nhiều phía. Chỉ cần tập chọn một hướng để khỏi phân tán.", thieu: "Con ít chất linh hoạt nên đôi khi cứng trước thay đổi. Thử nhường một chút, thay đổi nhỏ thường tốt hơn con nghĩ." }
};

export const BO_BA = "Mặt Trời là con là ai: lõi tính cách, điều con muốn trở thành. Mặt Trăng là con cảm thấy gì: thế giới bên trong, cách con tự an ủi và cần được chăm. Cung Mọc là người khác thấy con thế nào: ấn tượng đầu tiên, cách con bước vào phòng. Ba thứ này giống ba lớp của một người, và cung Mọc cần giờ sinh chính xác để tính.";

export const HOP_NGUYEN_TO = {
  'Lửa-Lửa': { diem: 82, loi: "Hai ngọn lửa gặp nhau thì vui, nhiều năng lượng và hiểu nhịp nhau. Chỉ cần nhớ đừng cùng bốc một lúc." },
  'Lửa-Khí': { diem: 88, loi: "Khí thổi lửa cháy sáng, hai con nhiều ý tưởng và hứng khởi cho nhau. Thêm chút thực tế là hoàn hảo." },
  'Lửa-Đất': { diem: 60, loi: "Lửa muốn chạy, đất muốn ở, nên cần nhịn nhau chút. Nhưng khi hợp lại, lửa sưởi đất và đất giữ lửa không tắt." },
  'Lửa-Nước': { diem: 55, loi: "Nước và lửa khác nhịp nên hay hiểu lầm lúc đầu. Nếu nhường nhau thì có hơi ấm như ấm nước đang sôi." },
  'Đất-Đất': { diem: 85, loi: "Hai con cùng thích vững vàng, thực tế và gắn bó. Hơi chậm thay đổi nên thỉnh thoảng rủ nhau làm điều mới." },
  'Đất-Nước': { diem: 86, loi: "Nước làm đất mềm, đất giữ nước không tràn đi. Hai con nuôi nhau như một khu vườn." },
  'Đất-Khí': { diem: 58, loi: "Một bên thích chắc, một bên thích bay, ban đầu hơi lệch nhịp. Học nhau thì đất có gió, gió có chỗ hạ cánh." },
  'Khí-Khí': { diem: 80, loi: "Hai con nói chuyện hết ngày chưa chán, nhiều ý tưởng vui. Nhớ chạm vào cảm xúc nữa nhé." },
  'Khí-Nước': { diem: 57, loi: "Một bên lý trí, một bên cảm xúc nên có lúc nói khác ngôn ngữ. Có kiên nhẫn là có mưa nhẹ và cầu vồng." },
  'Nước-Nước': { diem: 84, loi: "Hai con hiểu nhau không cần nói nhiều, thương nhau sâu. Nhớ có lúc nhìn bờ để khỏi cùng chìm trong cảm xúc." }
};

export const NGUON = [
  { ten: "Cafe Astrology: 12 trang cung (Aries ... Pisces), phần Sun, Moon, Ascendant, Mercury, Venus, Mars", url: "https://cafeastrology.com/zodiacaries.html", dungCho: "Mặt Trời, Mặt Trăng, Cung Mọc, Thuỷ, Kim, Hoả theo từng cung (đã đọc đủ 12 trang: zodiacaries ... zodiacpisces)", docDuoc: true, bang: ["MAT_TROI", "MAT_TRANG", "CUNG_MOC", "SAO_THUY", "SAO_KIM", "SAO_HOA"] },
  { ten: "Cafe Astrology: Jupiter in the Signs", url: "https://cafeastrology.com/natal/jupiterinsigns.html", dungCho: "Mộc Tinh theo cung", docDuoc: true, bang: ["SAO_MOC"] },
  { ten: "Cafe Astrology: Saturn in the Signs", url: "https://cafeastrology.com/natal/saturn-signs.html", dungCho: "Thổ Tinh theo cung", docDuoc: true, bang: ["SAO_THO"] },
  { ten: "Vice: Jupiter in the Signs", url: "https://www.vice.com/en/article/what-does-jupiter-in-the-signs-mean-in-my-birth-chart/", dungCho: "Mộc Tinh theo cung", docDuoc: true, bang: ["SAO_MOC"] },
  { ten: "Vice: Saturn in the Signs", url: "https://www.vice.com/en/article/what-does-saturn-in-the-signs-mean-in-my-birth-chart/", dungCho: "Thổ Tinh theo cung", docDuoc: true, bang: ["SAO_THO"] },
  { ten: "Vice: The 12 Moon Signs", url: "https://www.vice.com/en/article/the-12-moon-signs-in-astrology-and-what-yours-says-about-you/", dungCho: "Mặt Trăng theo cung: cảm xúc và điều cần", docDuoc: true, bang: ["MAT_TRANG"] },
  { ten: "Yahoo Lifestyle: What Is My Moon Sign? Guide to All 12 Moon Sign Personalities", url: "https://www.yahoo.com/lifestyle/moon-sign-guide-12-moon-045746406.html", dungCho: "Mặt Trăng theo cung: cảm xúc và điều cần", docDuoc: true, bang: ["MAT_TRANG"] },
  { ten: "Farmers Almanac: What Your Venus Sign Reveals", url: "https://www.almanac.com/what-your-venus-sign-reveals-about-love-romance-and-compatibility", dungCho: "Kim theo cung: cách yêu, điều trân trọng", docDuoc: true, bang: ["SAO_KIM"] },
  { ten: "Yahoo Lifestyle: What Is My Venus Sign? Guide to All 12 Venus Sign Personalities", url: "https://www.yahoo.com/lifestyle/venus-sign-guide-12-venus-050000180.html", dungCho: "Kim theo cung", docDuoc: true, bang: ["SAO_KIM"] },
  { ten: "YourTango: What Your Mars Sign Says About What Makes You Angry", url: "https://www.yourtango.com/node/362257", dungCho: "Hoả theo cung: điều làm nổi giận", docDuoc: true, bang: ["SAO_HOA"] },
  { ten: "Wikipedia: Astrological sign", url: "https://en.wikipedia.org/wiki/Astrological_sign", dungCho: "Ngày cung nhiệt đới, nguyên tố, tính chất, hành tinh cai quản cổ điển và hiện đại", docDuoc: true, bang: ["DU_KIEN", "NGUYEN_TO", "TINH_CHAT"] },
  { ten: "RoxyAPI: The 12 Zodiac Signs Explained", url: "https://roxyapi.com/blogs/12-zodiac-signs-explained-traits", dungCho: "Mặt Trời: điểm mạnh, điểm yếu, nghề, tình yêu theo cung", docDuoc: true, bang: ["MAT_TROI"] },
  { ten: "NatalEcho: Zodiac Signs", url: "https://natalecho.com/learn/astrology/zodiac-signs", dungCho: "Mặt Trời: điểm mạnh và điểm yếu theo cung", docDuoc: true, bang: ["MAT_TROI"] },
  { ten: "ZodiacSign.com: Zodiac Signs", url: "https://www.zodiacsign.com/zodiac-signs/", dungCho: "Mặt Trời và nguyên tố ở mức chung (trang chỉ nói theo nguyên tố, độ tin thấp hơn)", docDuoc: true, bang: ["MAT_TROI", "NGUYEN_TO", "HOP_NGUYEN_TO"] },
  { ten: "Intuitive Astrology (Molly McCord, Substack): The 12 Moon Signs", url: "https://intuitiveastrologymollymccord.substack.com/p/understanding-the-12-moon-signs-in", dungCho: "Mặt Trăng theo cung: bản chất cảm xúc và điều cần khi buồn", docDuoc: true, bang: ["MAT_TRANG"] },
  { ten: "Vice: The 12 Rising Signs", url: "https://www.vice.com/en/article/the-12-rising-signs-in-astrology-and-what-yours-says-about-you/", dungCho: "Cung Mọc: ấn tượng đầu tiên", docDuoc: true, bang: ["CUNG_MOC"] },
  { ten: "Farmers Almanac: Rising Signs Guide", url: "https://www.farmersalmanac.com/rising-signs-guide", dungCho: "Cung Mọc: ấn tượng đầu tiên", docDuoc: true, bang: ["CUNG_MOC"] },
  { ten: "mindbodygreen: Mercury Signs", url: "https://www.mindbodygreen.com/articles/mercury-signs", dungCho: "Thuỷ theo cung: cách nghĩ, nói, học", docDuoc: true, bang: ["SAO_THUY"] },
  { ten: "Vice: Mercury in the Signs", url: "https://www.vice.com/en/article/what-does-mercury-in-the-signs-mean-in-my-birth-chart", dungCho: "Thuỷ theo cung", docDuoc: true, bang: ["SAO_THUY"] },
  { ten: "Vice: Venus in the Signs", url: "https://www.vice.com/en/article/what-does-venus-in-the-signs-mean-in-my-birth-chart/", dungCho: "Kim theo cung: cách yêu, gu, điều trân trọng", docDuoc: true, bang: ["SAO_KIM"] },
  { ten: "Vice: Mars in the Signs", url: "https://www.vice.com/en/article/what-does-mars-in-the-signs-mean-in-my-birth-chart/", dungCho: "Hoả theo cung: động lực, cách giận", docDuoc: true, bang: ["SAO_HOA"] }
];

// Số nguồn ĐỌC ĐƯỢC đã đối chiếu cho mỗi bảng.
// Lưu ý: ZodiacSign.com chỉ nói theo nguyên tố nên độ tin thấp hơn; các nguồn phổ thông (Vice, Yahoo...) đều là trang đọc được nội dung.
export const DO_TIN = {
  MAT_TROI: '4 nguồn (Cafe Astrology, RoxyAPI, NatalEcho, ZodiacSign.com)',
  MAT_TRANG: '4 nguồn (Cafe Astrology, Molly McCord, Vice, Yahoo Lifestyle)',
  CUNG_MOC: '3 nguồn (Cafe Astrology, Vice, Farmers Almanac)',
  SAO_THUY: '3 nguồn (Cafe Astrology, mindbodygreen, Vice)',
  SAO_KIM: '4 nguồn (Cafe Astrology, Vice, Farmers Almanac, Yahoo Lifestyle)',
  SAO_HOA: '3 nguồn (Cafe Astrology, Vice, YourTango)',
  SAO_MOC: '2 nguồn (Cafe Astrology, Vice)',
  SAO_THO: '2 nguồn (Cafe Astrology, Vice)',
  NGUYEN_TO: '2 nguồn (Wikipedia, ZodiacSign.com)',
  TINH_CHAT: '1 nguồn (Wikipedia) kiểm chéo với kiến thức chuẩn',
  DU_KIEN: '1 nguồn đọc được (Wikipedia) cộng kết quả tìm kiếm khác'
};

export const DU_KIEN = [
  "Hoàng đạo nhiệt đới (tropical) bắt đầu Bạch Dương ở xuân phân (khoảng 20-21/3), gắn với mùa chứ không gắn với chòm sao; vì vậy mới có tin 'cung bị đổi' lặp lại mỗi vài năm.",
  "Mốc ngày thường dùng (có thể lệch 1 ngày tuỳ năm và giờ): Bạch Dương 21/3-19/4 (có nguồn ghi tới 20/4), Kim Ngưu 20/4-20/5, Song Tử 21/5-20/6, Cự Giải 21/6-22/7, Sư Tử 23/7-22/8, Xử Nữ 23/8-22/9, Thiên Bình 23/9-22/10, Bọ Cạp 23/10-21/11, Nhân Mã 22/11-21/12, Ma Kết 22/12-19/1, Bảo Bình 20/1-18/2, Song Ngư 19/2-20/3. Lệch 1 ngày giữa các nguồn: theo đa số, nên tính ngày chuyển cung theo giờ thiên văn cho người sinh sát mốc.",
  "Nguyên tố: Lửa (Bạch Dương, Sư Tử, Nhân Mã), Đất (Kim Ngưu, Xử Nữ, Ma Kết), Khí (Song Tử, Thiên Bình, Bảo Bình), Nước (Cự Giải, Bọ Cạp, Song Ngư).",
  "Tính chất (modality): Khởi xướng/Cardinal (Bạch Dương, Cự Giải, Thiên Bình, Ma Kết), Kiên định/Fixed (Kim Ngưu, Sư Tử, Bọ Cạp, Bảo Bình), Linh hoạt/Mutable (Song Tử, Xử Nữ, Nhân Mã, Song Ngư).",
  "Hành tinh cai quản cổ điển: Bạch Dương - Hoả, Kim Ngưu - Kim, Song Tử - Thuỷ, Cự Giải - Mặt Trăng, Sư Tử - Mặt Trời, Xử Nữ - Thuỷ, Thiên Bình - Kim, Bọ Cạp - Hoả, Nhân Mã - Mộc, Ma Kết - Thổ, Bảo Bình - Thổ, Song Ngư - Mộc.",
  "Hành tinh cai quản hiện đại thêm ba hành tinh ngoài: Bọ Cạp - Diêm Vương, Bảo Bình - Thiên Vương, Song Ngư - Hải Vương. Việc có tính ngoài hành tinh là chủ cai quản hay đồng chủ vẫn còn tranh luận giữa các trường phái; app dùng cả hai và gọi là cai quản đồng thời.",
  "Mặt Trời ở mỗi cung khoảng một tháng, Mặt Trăng khoảng 2,5 ngày, Cung Mọc đổi khoảng mỗi 2 giờ (nên cần giờ sinh), Thuỷ khoảng 2-4 tuần (luôn gần Mặt Trời, tối đa lệch một cung), Kim khoảng 4 tuần (lệch tối đa hai cung so với Mặt Trời), Hoả khoảng 6-7 tuần, Mộc khoảng 1 năm, Thổ khoảng 2,5 năm.",
  "Hệ nhà cung nguyên (whole sign houses) là cách đơn giản và phổ biến: cung Mọc là nhà 1 trọn, cung kế tiếp là nhà 2, v.v.; có nhiều hệ nhà khác (Placidus, Equal...) cho kết quả hơi khác khi gần biên nhà.",
  "Phẩm vị (dignity) thường được nhắc: Mặt Trời hưng ở Bạch Dương, Mặt Trăng hưng ở Kim Ngưu, Hoả hưng ở Ma Kết (rơi ở Cự Giải), Mộc hưng ở Cự Giải, Thổ hưng ở Thiên Bình, Kim hưng ở Song Ngư, Thuỷ hưng ở Xử Nữ. Chỉ dùng như chi tiết thêm vui.",
  "Chiêm tinh là truyền thống diễn giải biểu tượng, chưa có bằng chứng khoa học cho khả năng dự đoán; không dùng cho quyết định về sức khoẻ, tiền bạc hay pháp lý.",
  "Chiêm tinh Phương Tây (nhiệt đới) khác chiêm tinh Vedic/sidereal (theo chòm sao) khoảng 23-24 độ; app chỉ dùng hệ nhiệt đới."
];
