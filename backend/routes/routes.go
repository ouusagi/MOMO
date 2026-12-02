package routes

import (
	"momo/controllers"
	"momo/middleware"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func SetupRouter() *gin.Engine {
	r := gin.Default()
	r.Static("/uploads", "./uploads")

	r.Use(cors.New(cors.Config{
		AllowOrigins: []string{"*"},
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders: []string{"Origin", "Content-Type", "Authorization"},
	}))

	r.POST("/api/signup", controllers.Signup)
	r.POST("/api/login", controllers.Login)
	r.POST("/api/check-id", controllers.CheckUserID)
	r.POST("/api/check-username", controllers.CheckUserNames)

	auth := r.Group("/api")

	auth.Use(middleware.JwtMiddleware())
	{
		auth.POST("/expenses", controllers.CreateExpense)

		auth.GET("/expenses", controllers.GetExpense)
		auth.GET("/user", controllers.GetUser)
		auth.GET("/notifications", controllers.GetNotifications)

		auth.PUT("/expenses/:id", controllers.UpdateExpense)
		auth.PUT("/user/profile-image", controllers.UpdateProfileImage)
		auth.PUT("/user/username", controllers.UpdateUserName)
		auth.PUT("/user/budget", controllers.UpdateBudget)
		auth.PUT("/user/password", controllers.UpdatePassword)
		auth.PUT("/notifications/read", controllers.ReadNotifications)

		auth.DELETE("/expenses/:id", controllers.DeleteExpense)
		auth.DELETE("/user", controllers.DeleteUser)

		auth.POST("/ocr", controllers.AnalyzeReceipt)
	}

	return r
}
