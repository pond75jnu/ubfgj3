using System;
using System.Collections.Generic;
using System.Data;
using System.Data.SqlClient;
using System.Globalization;
using System.Web;
using System.Web.Script.Serialization;
using System.Web.SessionState;

public class UgandaPage : System.Web.UI.Page
{
    protected override void OnInit(EventArgs e)
    {
        if (!User.Identity.IsAuthenticated) { System.Web.Security.FormsAuthentication.RedirectToLoginPage(); return; }
        if (!UgandaApi.Allowed(this is UgandaItemsPage)) throw new HttpException(403, "접근 권한이 없습니다.");
        ViewStateUserKey = Session.SessionID;
        base.OnInit(e);
    }
}

public class UgandaItemsPage : UgandaPage { }

public class UgandaApi : IHttpHandler, IRequiresSessionState
{
    public bool IsReusable { get { return false; } }
    public static bool Allowed(bool items = false)
    {
        try {
            if (!UserInfo.IsAdminOrManager(UserInfo.UserRole)) return false;
            DataTable rows = EfStoredProcedure.ExecuteDataSet("dbo.SP_uganda_read",new SqlParameter("@kind",items ? "accessItems" : "access")).Tables[0];
            if(rows.Rows.Count != (items ? 7 : 6)) return false;
            Dictionary<string,DataRow> paths = new Dictionary<string,DataRow>();
            foreach(DataRow r in rows.Rows) {
                if(r["menu_auth"].ToString().Trim()!="manager") return false;
                paths.Add(r["menu_path"].ToString(),r);
            }
            foreach(string k in new[]{"registration","income","expenses","status"})
                if(!paths["/uganda/"+k+".aspx"]["parent_seq"].Equals(paths["/uganda-home"]["seq"])) return false;
            return paths["/uganda/mission.aspx"]["parent_seq"].ToString()=="4"
                && (!items || paths["/uganda/items.aspx"]["parent_seq"].ToString()=="4");
        } catch { return false; }
    }

    static List<Dictionary<string,object>> Rows(DataTable table)
    {
        var rows = new List<Dictionary<string,object>>();
        foreach(DataRow r in table.Rows) {
            var row = new Dictionary<string,object>();
            foreach(DataColumn c in table.Columns) {
                object x=r[c];
                row[c.ColumnName]=x==DBNull.Value ? null : x is DateTime ? ((DateTime)x).ToString("yyyy-MM-dd",CultureInfo.InvariantCulture) : x;
            }
            rows.Add(row);
        }
        return rows;
    }
    static void ValidateInput(Dictionary<string,object> values)
    {
        foreach(var entry in values) {
            var s=entry.Value as string;
            if(s==null) continue;
            int max=200;
            switch(entry.Key) {
                case "introduction": max=20000; break;
                case "bank_info": max=300; break;
                case "payment_item_desc": max=1000; break;
                case "memo": max=500; break;
                case "mission_name": max=100; break;
                case "item_nm": case "nm": max=50; break;
                case "p": case "payment":
                    if(!System.Text.RegularExpressions.Regex.IsMatch(s,@"\A[0-9]{1,18}\z")) throw new FormatException();
                    break;
                case "v": case "active": max=18; break;
                case "g": case "st": case "o": max=1; break;
                case "op": max=20; break;
            }
            if(s.Length>max) throw new FormatException();
        }
    }
    static string Mime(byte[] b)
    {
        string s=BitConverter.ToString(b,0,Math.Min(b.Length,8));
        if(s.StartsWith("25-50-44-46-2D")) return "application/pdf";
        if(s.StartsWith("FF-D8-FF")) return "image/jpeg";
        if(s=="89-50-4E-47-0D-0A-1A-0A") return "image/png";
        throw new FormatException();
    }
    // Keep each tab's edit target independent even when the global selection changes.
    static string Token(HttpContext ctx, string kind, int mission, bool create)
    {
        string key = "uganda:" + UserInfo.UserID + ":" +
            (kind == "switch" || kind == "mission" ? "mission" : kind + ":" + mission);
        if (create && ctx.Session[key] == null) ctx.Session[key] = Guid.NewGuid().ToString();
        return ctx.Session[key] as string;
    }

    public void ProcessRequest(HttpContext ctx)
    {
        var q=ctx.Request;
        var response=ctx.Response;
        response.Cache.SetNoStore();
        response.ContentType="application/json";
        response.TrySkipIisCustomErrors=true;
        var js=new JavaScriptSerializer { MaxJsonLength=8388608 };
        string k=q.QueryString["kind"];
        if(!Allowed(k=="items")){ response.StatusCode=403; response.Write("{}"); return; }
        try {
            if(Array.IndexOf(new[]{"registration","mission","income","expenses","status","switch","items"},k)<0) throw new FormatException();
            int m=int.Parse(q.QueryString["m"]??"0"), id=int.Parse(q.QueryString["id"]??"0");
            if(m<0 || id<0 || (k=="items" && (m!=0 || id!=0))) throw new FormatException();
            if(q.HttpMethod=="GET") {
                DataSet d=EfStoredProcedure.ExecuteDataSet("dbo.SP_uganda_read",new SqlParameter("@kind",k),new SqlParameter("@m",m),new SqlParameter("@id",id));
                if(k=="items") {
                    response.Write(js.Serialize(new {items=Rows(d.Tables[0]), token=Token(ctx,k,0,true)}));
                    return;
                }
                if(id>0) {
                    if(d.Tables[0].Rows.Count==0 || d.Tables[0].Rows[0].IsNull("attachment")) {response.StatusCode=404;return;}
                    var r=d.Tables[0].Rows[0];
                    byte[] b=(byte[])r["attachment"];
                    response.ContentType=Mime(b);
                    response.AddHeader("X-Content-Type-Options","nosniff");
                    response.AddHeader("Content-Disposition","attachment; filename*=UTF-8''"+Uri.EscapeDataString(r["filename"].ToString()));
                    response.BinaryWrite(b); return;
                }
                if (m == 0) {
                    foreach(DataRow mission in d.Tables[0].Rows)
                        if ((bool)mission["is_active"]) m = (int)mission["seq"];
                }
                response.Write(js.Serialize(new { missions=Rows(d.Tables[0]),people=Rows(d.Tables[1]),items=Rows(d.Tables[2]),payments=Rows(d.Tables[3]),totals=Rows(d.Tables[4])[0],groups=Rows(d.Tables[5]),token=Token(ctx,k,m,true) }));
                return;
            }
            if(q.HttpMethod!="POST" || Token(ctx,k,m,false)==null || q.Headers["X-Uganda"]!=Token(ctx,k,m,false)) {response.StatusCode=403;response.Write("{}");return;}
            string json=q.Unvalidated.Form["data"];
            var payload=js.Deserialize<Dictionary<string,object>>(json);
            ValidateInput(payload);
            if(payload.ContainsKey("rows"))
                foreach(var r in (System.Collections.IEnumerable)payload["rows"])
                    ValidateInput((Dictionary<string,object>)r);
            byte[] file=null;
            string name=null;
            if(q.Files.Count>0 && q.Files[0].ContentLength>0){
                var f=q.Files[0];
                if(f.ContentLength>10485760) throw new FormatException();
                name=System.IO.Path.GetFileName(f.FileName);
                file=new System.IO.BinaryReader(f.InputStream).ReadBytes(f.ContentLength);
                string ext=System.IO.Path.GetExtension(name).ToLowerInvariant();
                if(name.Length>255 || file.Length!=f.ContentLength || Mime(file)!=(ext==".pdf"?"application/pdf":ext==".png"?"image/png":ext==".jpeg"||ext==".jpg"?"image/jpeg":"")) throw new FormatException();
            }
            object result=EfStoredProcedure.ExecuteScalar("dbo.SP_uganda_write",
                new SqlParameter("@kind",k),new SqlParameter("@m",m),new SqlParameter("@actor",UserInfo.UserID),
                new SqlParameter("@json",SqlDbType.NVarChar,-1){Value=json},
                new SqlParameter("@request",Guid.Parse(q.Form["request"])),
                new SqlParameter("@filename",SqlDbType.NVarChar,255){Value=(object)name??DBNull.Value},
                new SqlParameter("@file",SqlDbType.VarBinary,-1){Value=(object)file??DBNull.Value});
            response.Write(js.Serialize(new {m=result}));
        } catch(SqlException ex) {
            response.StatusCode=409;
            if (ex.Number == 51008) {
                response.StatusCode = 403;
                response.Write(js.Serialize(new { error = "우간다실무 권한이 없습니다." }));
                return;
            }
            string msg=ex.Number==51002?"다른 사용자가 변경했습니다. 새로 조회해 주세요.":ex.Number==51004?"삭제할 수 없거나 처리 상태가 다릅니다.":ex.Number==2601||ex.Number==2627?"중복된 차수 또는 항목입니다.":ex.Number==51003?ex.Message:"차수와 입력값을 확인해 주세요.";
            response.Write(js.Serialize(new {error=msg}));
        } catch(Exception) {
            response.StatusCode=400;
            response.Write(js.Serialize(new {error="입력값 및 첨부파일을 확인해 주세요."}));
        }
    }
}
