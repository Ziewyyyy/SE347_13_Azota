const errorHandler = (err,req,res,next) => {
    console.error('Error Stack: ',err.stack);

    if (err.name==='ZodError') {
        return res.status(400).json({
            success:false,
            message: 'Dữ liệu không hợp lệ',
            errors: err.issues.map(e=>({
                field: e.path.join('.'),message: e.message
            }))
        });
    }
    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ success: false, message: 'Tệp vượt quá kích thước cho phép' });
    }
    if (err.name === 'MulterError') {
        return res.status(400).json({ success: false, message: 'Dữ liệu tải tệp không hợp lệ' });
    }
    const statusCode=err.statusCode||500;
    res.status(statusCode).json({
        success:false,
        message: err.message || "Lỗi máy chủ nội bộ!"
    });
}
module.exports=errorHandler;
