//express module 불러오기
const express = require('express');


//라우터 생성
const router = express.Router();

// 로그인 여부 확인
router.use((req, res, next) => {
    if (!req.session.userid) {
        return res.redirect('/user/login');
    }
    next();
});

// 라우터 설정
router.route('/write')
.get((req,res) => {
    res.render('write');

})
.post(async(req,res) => {
// post data 얻기
    const {title, content} = req.body;
    const userid = req.session.userid;

    if ( !userid || !title || !content) {
     return res.status(400).send('필수값이 입력되지 않았습니다.');
}
    //mysql 모듈 불러오기
    const dbConn = require('../db/dbConnect');
    
    // 글 등록
    try{
        let sql=`insert into board values(NULL,'${userid}', '${title}','${content}',0,now(),'')`;
        let [results] = await dbConn.query(sql);
        console.log('글 등록 성공:', results);
        return res.redirect('/board/list');
    }catch(err) {
        console.error('쿼리 실행 오류:', err);
        return res.status(400).send('쿼리 실행 오류');
    }
    });

//글 목록
router.route('/list{:page}') // 선택적 파라메터로 page 받기
.get(async (req,res)=> {
    let page = req.params.page || 0; // 페이지 받기
    //변수 설정
    let totalCount =0; // 전체 글의 수
    let pageCount =5; // 페이지 당 글의 수
    let totalPage = 0; // 전체 페이지 수
    let offset =0; // 페이지의 시작 글 위치
    //db연결
    let dbConn = require('../db/dbConnect');
    try{
        //전체 글의 수 조회
        let sql = `select count(*) as cnt from board`;
        let [results] = await dbConn.query(sql);
        totalCount = results[0].cnt;
        totalPage = Math.ceil(totalCount/pageCount);
        if( page <0 ) page =0;
        if(page >= totalPage ) page = totalPage-1;
        offset = page * pageCount;
    }catch(err) {
        console.error('전체 글 수 조회 오류:',err);
        return res.status(400).send('전체 글 수 조회 오류');
    }
    // 페이지 글 목록 조회
    try{
        let sql = `select idx, userid, title, reg_date, hit from board order by idx desc limit ${offset}, ${pageCount}`;
        let [rows] = await dbConn.query(sql);
        return res.render('list', {rows:rows, page: page, totalPage: totalPage});
    }
    catch(err) {
        console.error(`${page} 페이지 글 목록 조회 오류:`, err);
        return res.status(400).send('게시판 목록 조회 오류');

    }

});
//글보기
router.route('/view/:idx')
.get(async (req,res)=> {
    let idx=req.params.idx;
    //db연결
    let dbConn=require('../db/dbConnect');
    
    function n12br(str){
        if(typeof str !== 'string') return str;
        return str.replace(/\n/g, '<br>');
    }

    try{
        let sql = `select * from board where idx = ${idx}`;
let [rows] = await dbConn.query(sql);

if(rows.length == 0) {
    return res.status(400).send('글이 존재하지 않습니다.');
}

// 작성자가 아닌 경우에만 조회수 증가
if(req.session.userid != rows[0].userid) {
    let hitSql = `update board set hit = hit + 1 where idx = ${idx}`;
    await dbConn.query(hitSql);
    rows[0].hit++;
}
//줄바꿈 처리
rows[0].content = n12br(rows[0].content);
let page = req.query.page || 0;
let isWriter = (req.session.userid == rows[0].userid);

// 좋아요 수 조회
let likeSql = `select count(*) as cnt from board_like where idx = ?`;
let [likeRows] = await dbConn.query(likeSql, [idx]);
let likeCount = likeRows[0].cnt;

// 내가 좋아요를 눌렀는지 확인
let checkSql = `select * from board_like where idx = ? and userid = ?`;
let [checkRows] = await dbConn.query(checkSql, [idx, req.session.userid]);
let isLiked = checkRows.length > 0;

return res.render('view', {
    row: rows[0],
    page: page,
    isWriter: isWriter,
    likeCount: likeCount,
    isLiked: isLiked
});
        
    } catch(err) {
        console.error('${idx} 글번호 조회 오류:');
        return res.status(400).send('글 조회 오류');

    }
})

// 좋아요 등록 및 취소
router.post('/like/:idx', async (req, res) => {
    let idx = req.params.idx;
    let userid = req.session.userid;
    let page = req.query.page || 0;

    const dbConn = require('../db/dbConnect');

    try {
        // 기존 좋아요 여부 확인
        let sql = `select * from board_like where idx = ? and userid = ?`;
        let [rows] = await dbConn.query(sql, [idx, userid]);

        if (rows.length > 0) {
            // 이미 좋아요를 눌렀으면 취소
            let delSql = `delete from board_like where idx = ? and userid = ?`;
            await dbConn.query(delSql, [idx, userid]);
        } else {
            // 좋아요를 누르지 않았다면 등록
            let insertSql = `insert into board_like (idx, userid) values (?, ?)`;
            await dbConn.query(insertSql, [idx, userid]);
        }

        return res.redirect(`/board/view/${idx}?page=${page}`);

    } catch(err) {
        console.error('좋아요 처리 오류:', err);
        return res.status(400).send('좋아요 처리 오류');
    }
});

//글 수정
router.route('/edit/:idx')
.get(async (req,res) => {
 let idx=req.params.idx;
    //db연결
    let dbConn=require('../db/dbConnect');
    

    try{
        let sql = `select * from board where idx = ${idx}`;
        let [rows] = await dbConn.query(sql);
        if(rows.length ==0 ) return res.status(400).send('글이 존재하지 않습니다.');

    if(req.session.userid != rows[0].userid) {
    return res.status(403).send('작성자만 수정할 수 있습니다.');
}

    return res.render('edit', {row: rows[0] });
    } catch(err) {
        console.error('${idx} 글번호 수정 오류:');
        return res.status(400).send('글 조회 오류');

    }
})
.post(async (req,res) => {
    //글 번호 파라메터
    let idx = req.params.idx;

    // post data 얻기
    const {userid, title, content} = req.body;
    if ( !userid || !title || !content) {
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }

    //mysql 모듈 불러오기
    const dbConn = require('../db/dbConnect');

    // 작성자 확인
    try{
        let sql = `select userid from board where idx = ${idx}`;
        let [rows] = await dbConn.query(sql);

        if(rows.length == 0) return res.status(400).send('글이 존재하지 않습니다.');

        if(req.session.userid != rows[0].userid) {
            return res.status(403).send('작성자만 수정할 수 있습니다.');
        }
    }catch(err) {
        console.error('작성자 확인 오류:', err);
        return res.status(400).send('작성자 확인 오류');
    }

    // 글 수정
    try{
        let sql=`update board set title='${title}', content='${content}' where idx = ${idx}`;
        let [results] = await dbConn.query(sql);
        return res.redirect('/board/list');
    }catch(err) {
        console.error('업데이트 쿼리 실행 오류:', err);
        return res.render('edit_res',{error:true});
    }
});
//글삭제
router.route('/del/:idx')
.get(async (req,res)=> {
    let idx = req.params.idx;
    const dbConn = require('../db/dbConnect');

    try{
        let sql = `select userid from board where idx = ${idx}`;
        let [rows] = await dbConn.query(sql);

        if(rows.length == 0) return res.status(400).send('글이 존재하지 않습니다.');

        if(req.session.userid != rows[0].userid) {
            return res.status(403).send('작성자만 삭제할 수 있습니다.');
        }

        return res.render('del');
    }catch(err) {
        console.error('작성자 확인 오류:', err);
        return res.status(400).send('작성자 확인 오류');
    }


})
.post(async (req,res)=> {
    let idx = req.params.idx;

    //mysql 모듈 불러오기
    const dbConn = require('../db/dbConnect');

    // 작성자 확인
    try{
        let sql = `select userid from board where idx = ${idx}`;
        let [rows] = await dbConn.query(sql);

        if(rows.length == 0) return res.status(400).send('글이 존재하지 않습니다.');

        if(req.session.userid != rows[0].userid) {
            return res.status(403).send('작성자만 삭제할 수 있습니다.');
        }
    }catch(err) {
        console.error('작성자 확인 오류:', err);
        return res.status(400).send('작성자 확인 오류');
    }

    // 글 삭제
    try{
        let sql=`delete from board where idx = ${idx}`;
        let [results] = await dbConn.query(sql);
        return res.redirect('/board/list');
    }catch(err) {
        console.error('업데이트 쿼리 실행 오류:', err);
        return res.render('del_res',{error:true});
    }
});
module.exports = router;