using System;
using System.Data.SqlClient;
using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Threading;
using System.Web;
using System.Web.Security;
using System.Web.UI;

public static class LocalTestUser
{
    private const string _localtest_user = "pond75";
    private const string CookieName = "UBFLocalTestAuth";
    private const string SessionPurpose = "ubfgj3.kr.LocalTestUser/" + _localtest_user;
    private const string SignedOut = "signed-out";
    private const string AlertKey = "LocalTestUserAlert";

    private static readonly Lazy<bool> IsIisExpress = new Lazy<bool>(CheckIisExpress);

    public static void Authenticate(HttpContext context)
    {
        if (!IsEnabled(context) || context.Request.IsAuthenticated
            || String.Equals(context.Request.Headers["Sec-Fetch-Site"], "cross-site", StringComparison.OrdinalIgnoreCase))
            return;

        HttpCookie cookie = context.Request.Cookies[CookieName];
        if (cookie != null && cookie.Value == SignedOut)
            return;

        if (!HasValidSession(cookie))
        {
            string path = CodeHelper.ToCanonicalPath(context.Request.Path);
            bool isHome = path == "/";
            if (context.Request.HttpMethod != "GET"
                || (!isHome && !context.Request.Path.EndsWith(".aspx", StringComparison.OrdinalIgnoreCase))
                || path.Equals("/member/login", StringComparison.OrdinalIgnoreCase)
                || path.Equals("/member/logout", StringComparison.OrdinalIgnoreCase))
                return;

            MembershipUser member;
            try
            {
                member = Membership.GetUser(_localtest_user, false);
            }
            catch (SqlException ex)
            {
                context.Trace.Warn("LocalTestUser", "DB 사용자 조회 실패", ex);
                ShowOnHome(context, isHome, "로컬테스트 - 사용자 조회에 실패했습니다.");
                return;
            }

            if (member == null)
            {
                ShowOnHome(context, isHome, "로컬테스트 - 등록된 사용자가 아닙니다.");
                return;
            }

            long expires = DateTime.UtcNow.Add(FormsAuthentication.Timeout).Ticks;
            byte[] protectedToken = MachineKey.Protect(BitConverter.GetBytes(expires), SessionPurpose);
            SetCookie(context, HttpServerUtility.UrlTokenEncode(protectedToken));
        }

        // 페이지와 사용자 컨트롤이 생성되기 전에 기존 Membership과 Roles에 사용자 정보를 전달합니다.
        RolePrincipal principal = new RolePrincipal(new GenericIdentity(_localtest_user, "LocalTestUser"));
        context.User = principal;
        Thread.CurrentPrincipal = principal;
    }

    public static void SignOut(HttpContext context)
    {
        if (IsEnabled(context))
            SetCookie(context, SignedOut);
    }

    public static void RegisterAlert(Page page)
    {
        string message = HttpContext.Current.Items[AlertKey] as string;
        if (message != null)
            page.ClientScript.RegisterStartupScript(typeof(LocalTestUser), AlertKey,
                "alert(" + HttpUtility.JavaScriptStringEncode(message, true) + ");", true);
    }

    private static bool CheckIisExpress()
    {
        using (Process process = Process.GetCurrentProcess())
            return process.ProcessName.Equals("iisexpress", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsEnabled(HttpContext context)
    {
        IPAddress address;
        return context.IsDebuggingEnabled && context.Request.Url.IsLoopback
            && IPAddress.TryParse(context.Request.UserHostAddress, out address) && IPAddress.IsLoopback(address)
            && IsIisExpress.Value;
    }

    private static bool HasValidSession(HttpCookie cookie)
    {
        if (cookie == null || String.IsNullOrEmpty(cookie.Value))
            return false;

        try
        {
            byte[] protectedToken = HttpServerUtility.UrlTokenDecode(cookie.Value);
            if (protectedToken == null || protectedToken.Length == 0)
                return false;

            byte[] token = MachineKey.Unprotect(protectedToken, SessionPurpose);
            return token != null && token.Length == sizeof(long)
                && BitConverter.ToInt64(token, 0) > DateTime.UtcNow.Ticks;
        }
        catch (FormatException)
        {
            return false;
        }
        catch (CryptographicException)
        {
            return false;
        }
    }

    private static void SetCookie(HttpContext context, string value)
    {
        context.Response.Cookies.Set(new HttpCookie(CookieName, value)
        {
            HttpOnly = true,
            Secure = context.Request.IsSecureConnection,
            Path = "/"
        });
    }

    private static void ShowOnHome(HttpContext context, bool isHome, string message)
    {
        if (isHome)
        {
            context.Items[AlertKey] = message;
            return;
        }

        context.Response.Redirect(VirtualPathUtility.ToAbsolute("~/"), false);
        context.ApplicationInstance.CompleteRequest();
    }
}
