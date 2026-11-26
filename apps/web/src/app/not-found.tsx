import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="relative flex h-[90vh] w-full items-center justify-center overflow-hidden bg-white">
      <div className="absolute left-1/2 top-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500/15 blur-[50px]" />
      <div className="relative z-10 max-w-[600px] p-8 text-center">
        <h1 className="bg-gradient-to-br from-indigo-500 to-purple-500 bg-clip-text text-8xl font-black leading-none tracking-tight text-transparent">
          404
        </h1>
        <div className="mx-auto my-6 h-1 w-20 rounded bg-gradient-to-r from-indigo-500 to-purple-500" />
        <h2 className="mb-4 text-2xl font-bold text-neutral-900">
          Không tìm thấy trang yêu cầu
        </h2>
        <p className="mb-10 text-base leading-relaxed text-gray-600">
          Trang bạn đang tìm kiếm có thể đã bị xóa, thay đổi tên hoặc tạm thời
          không khả dụng.
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-3 rounded-xl border border-black/10 bg-black/5 px-7 py-3.5 text-base font-semibold text-neutral-900 transition hover:-translate-y-0.5 hover:border-indigo-500"
        >
          <span>←</span>
          <span>Quay lại trang chủ</span>
        </Link>
      </div>
    </div>
  );
}
